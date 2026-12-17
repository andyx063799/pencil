use notify::{event::EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::{
        atomic::AtomicU64,
        mpsc::{self, RecvTimeoutError},
        Arc,
    },
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter};

use crate::commands::vault::{is_recent_self_write, relative_path, STORYLINES_FILE};

const DEBOUNCE: Duration = Duration::from_millis(450);
const ATTACHMENT_EXTENSIONS: [&str; 10] = [
    "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "pdf", "txt",
];

/// Owns the platform watcher. Dropping it stops the watcher and lets the
/// background debounce thread exit.
pub struct VaultWatcher {
    _watcher: RecommendedWatcher,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsChange {
    /// Vault-relative Markdown files that were created, modified or removed.
    pub paths: Vec<String>,
    /// True when the change cannot be handled incrementally (folders, renames
    /// of non-note entries, metadata or unknown events) and the renderer must
    /// fall back to a complete snapshot.
    pub structural: bool,
}

fn is_relevant(path: &Path) -> bool {
    // The vault trash is a hidden implementation detail: changes inside it
    // should never trigger a reload of the visible vault.
    if path
        .components()
        .any(|component| component.as_os_str() == ".pencil-trash")
    {
        return false;
    }

    let Some(name) = path.file_name().map(|n| n.to_string_lossy().to_string()) else {
        return false;
    };

    // Ignore our own atomic-write temporary files.
    if name.contains(".pencil-tmp-") {
        return false;
    }

    // Hidden entries are app/vault metadata; expose only the Storylines file.
    // The file keeps its historical name for compatibility with existing vaults.
    !name.starts_with('.') || name == STORYLINES_FILE
}

fn has_attachment_extension(relative: &str) -> bool {
    Path::new(relative)
        .extension()
        .map(|ext| ext.to_string_lossy().to_ascii_lowercase())
        .map(|ext| ATTACHMENT_EXTENSIONS.contains(&ext.as_str()))
        .unwrap_or(false)
}

fn is_markdown(relative: &str) -> bool {
    relative.to_ascii_lowercase().ends_with(".md")
}

/// Classify the final filesystem state of every touched path after the
/// debounce window. This naturally collapses create+delete sequences and
/// handles renames reported as two separate paths by notify.
fn classify(root: &Path, pending: &HashSet<PathBuf>) -> FsChange {
    let mut paths = HashSet::new();
    let mut structural = false;

    for path in pending {
        let rel = relative_path(root, path);
        if rel.is_empty() {
            structural = true;
            continue;
        }

        if rel == STORYLINES_FILE {
            structural = true;
            continue;
        }

        let metadata = std::fs::metadata(path).ok();
        if let Some(meta) = metadata {
            if meta.is_dir() {
                structural = true;
            } else if is_markdown(&rel) {
                paths.insert(rel);
            } else if has_attachment_extension(&rel) {
                // Attachments do not change the note index.
            } else {
                structural = true;
            }
        } else if is_markdown(&rel) {
            paths.insert(rel);
        } else if !has_attachment_extension(&rel) {
            structural = true;
        }
    }

    if structural {
        // A full snapshot already covers every individual path.
        paths.clear();
    }

    let mut sorted: Vec<String> = paths.into_iter().collect();
    sorted.sort();
    FsChange {
        paths: sorted,
        structural,
    }
}

pub fn start(
    app: AppHandle,
    root: PathBuf,
    last_write_ms: Arc<AtomicU64>,
) -> Result<VaultWatcher, String> {
    let (tx, rx) = mpsc::channel::<notify::Result<notify::Event>>();

    let mut watcher = notify::recommended_watcher(move |result| {
        let _ = tx.send(result);
    })
    .map_err(|e| e.to_string())?;

    watcher
        .watch(&root, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    thread::spawn(move || {
        let mut pending: HashSet<PathBuf> = HashSet::new();

        loop {
            match rx.recv_timeout(DEBOUNCE) {
                Ok(Ok(event)) => {
                    if matches!(event.kind, EventKind::Access(_)) {
                        continue;
                    }
                    for path in event.paths {
                        if is_relevant(&path) {
                            pending.insert(path);
                        }
                    }
                }
                Ok(Err(error)) => {
                    eprintln!("Pencil watcher: {error}");
                    // Unknown backend error: force a structural fallback so
                    // the renderer never stays stale.
                    pending.insert(root.clone());
                }
                Err(RecvTimeoutError::Timeout) => {
                    if pending.is_empty() {
                        continue;
                    }
                    let change = classify(&root, &pending);
                    pending.clear();
                    if change.paths.is_empty() && !change.structural {
                        continue;
                    }
                    if !is_recent_self_write(&last_write_ms) {
                        let _ = app.emit("vault:fs-changed", change);
                    }
                }
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
    });

    Ok(VaultWatcher { _watcher: watcher })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn attachments_are_not_treated_as_structural() {
        assert!(has_attachment_extension("adjuntos/foto.PNG"));
        assert!(!has_attachment_extension("adjuntos/nota.md"));
        assert!(!has_attachment_extension("carpeta"));
    }

    #[test]
    fn markdown_detection_is_case_insensitive() {
        assert!(is_markdown("Capitulo.MD"));
        assert!(!is_markdown("adjuntos/imagen.png"));
    }
}
