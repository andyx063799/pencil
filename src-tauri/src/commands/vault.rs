use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Component, Path, PathBuf},
    process,
    sync::atomic::Ordering,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

use crate::{watcher, AppState};

// Historical vault metadata name, kept so existing vaults keep their
// Storylines data after the rename to Pencil.
pub(crate) const STORYLINES_FILE: &str = ".loomvault-storylines.json";
const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES: u64 = 15 * 1024 * 1024;
const ATTACHMENTS_FOLDER: &str = "adjuntos";
const LAST_WRITE_WINDOW_MS: u64 = 900;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredFileRecord {
    pub path: String,
    pub raw_content: String,
    #[serde(default)]
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Storyline {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub characters: Vec<String>,
    #[serde(default)]
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSnapshot {
    pub files: Vec<StoredFileRecord>,
    pub folders: Vec<String>,
    pub storylines: Vec<Storyline>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveVault {
    pub root: String,
    pub created: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultChanges {
    pub files: Vec<StoredFileRecord>,
    pub removed: Vec<String>,
    pub storylines: Option<Vec<Storyline>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentData {
    pub mime: String,
    pub data_base64: String,
}

pub(crate) fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn active_root(state: &State<'_, AppState>) -> Result<PathBuf, String> {
    state
        .vault
        .lock()
        .map_err(|_| "El estado de la bóveda está bloqueado".to_string())?
        .clone()
        .ok_or_else(|| "No hay ninguna bóveda activa".to_string())
}

fn lock_error() -> String {
    "El estado interno de Pencil está bloqueado".to_string()
}

/// Reject absolute paths, `..`, Windows prefixes and hidden path components.
/// Hidden components are rejected on purpose so a compromised renderer cannot
/// modify `.git`, `.ssh`, application metadata, etc.
fn normalize_relative(relative_path: &str) -> Result<PathBuf, String> {
    let trimmed = relative_path.trim();
    if trimmed.is_empty() {
        return Err("La ruta está vacía".to_string());
    }

    let raw = Path::new(trimmed);
    if raw.is_absolute() {
        return Err("No se permiten rutas absolutas".to_string());
    }

    let mut clean = PathBuf::new();
    for component in raw.components() {
        match component {
            Component::Normal(part) => {
                let text = part.to_string_lossy();
                if text.starts_with('.') {
                    return Err("No se permiten archivos ni carpetas ocultas".to_string());
                }
                clean.push(part);
            }
            Component::CurDir => {}
            _ => return Err("La ruta contiene componentes no permitidos".to_string()),
        }
    }

    if clean.as_os_str().is_empty() {
        return Err("La ruta está vacía".to_string());
    }

    Ok(clean)
}

/// Resolve a relative vault path and guarantee it stays inside the canonical
/// vault root, including when the parent directory is a symlink.
pub(crate) fn resolve_safe(
    root: &Path,
    relative_path: &str,
    create_parent: bool,
) -> Result<PathBuf, String> {
    let relative = normalize_relative(relative_path)?;
    let canonical_root = fs::canonicalize(root).map_err(|e| e.to_string())?;
    let target = canonical_root.join(relative);
    let parent = target
        .parent()
        .ok_or_else(|| "La ruta no tiene un directorio padre válido".to_string())?
        .to_path_buf();

    if create_parent {
        // Validate the closest existing ancestor before creating anything so a
        // symlinked subdirectory cannot be used to create folders outside the
        // vault root.
        let mut ancestor = parent.as_path();
        while !ancestor.exists() {
            ancestor = ancestor
                .parent()
                .ok_or_else(|| "La ruta no tiene un directorio padre válido".to_string())?;
        }
        let canonical_ancestor = fs::canonicalize(ancestor).map_err(|e| e.to_string())?;
        if !canonical_ancestor.starts_with(&canonical_root) {
            return Err("Ruta fuera de la bóveda rechazada".to_string());
        }
        fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
    }

    let canonical_parent = fs::canonicalize(&parent).map_err(|e| e.to_string())?;
    if !canonical_parent.starts_with(&canonical_root) {
        return Err("Ruta fuera de la bóveda rechazada".to_string());
    }

    if target.exists() {
        let canonical_target = fs::canonicalize(&target).map_err(|e| e.to_string())?;
        if !canonical_target.starts_with(&canonical_root) {
            return Err("Ruta fuera de la bóveda rechazada".to_string());
        }
    }

    Ok(target)
}

pub(crate) fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "La ruta no tiene un directorio padre válido".to_string())?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;

    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .ok_or_else(|| "La ruta no tiene un nombre de archivo válido".to_string())?;
    let tmp = parent.join(format!(".{}.pencil-tmp-{}", file_name, process::id()));

    {
        let mut file = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        file.write_all(bytes).map_err(|e| e.to_string())?;
        file.sync_all().map_err(|e| e.to_string())?;
    }

    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

pub(crate) fn relative_path(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn read_storylines(root: &Path) -> Vec<Storyline> {
    let meta_path = root.join(STORYLINES_FILE);
    fs::read_to_string(meta_path)
        .ok()
        .and_then(|raw| serde_json::from_str::<Vec<Storyline>>(&raw).ok())
        .unwrap_or_default()
}

fn write_storylines(root: &Path, storylines: &[Storyline]) -> Result<(), String> {
    let raw = serde_json::to_string_pretty(storylines).map_err(|e| e.to_string())?;
    atomic_write(&root.join(STORYLINES_FILE), raw.as_bytes())
}

fn walk_vault(
    root: &Path,
    dir: &Path,
    files: &mut Vec<StoredFileRecord>,
    folders: &mut Vec<String>,
) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();

        // Hidden entries are reserved for application/vault metadata.
        if name.starts_with('.') {
            continue;
        }

        let file_type = entry.file_type().map_err(|e| e.to_string())?;
        let path = entry.path();

        // Symlinks are intentionally ignored to avoid leaving the vault root.
        if file_type.is_dir() {
            let rel = relative_path(root, &path);
            folders.push(rel);
            walk_vault(root, &path, files, folders)?;
            continue;
        }

        if !file_type.is_file() || !name.to_lowercase().ends_with(".md") {
            continue;
        }

        let meta = entry.metadata().map_err(|e| e.to_string())?;
        if meta.len() > MAX_FILE_BYTES {
            continue;
        }

        let raw_content = match fs::read_to_string(&path) {
            Ok(content) => content,
            Err(_) => continue,
        };

        files.push(StoredFileRecord {
            path: relative_path(root, &path),
            raw_content,
            updated_at: modified_ms(&meta),
        });
    }
    Ok(())
}

#[tauri::command]
pub fn get_default_vault_root(app: AppHandle) -> Result<String, String> {
    let resolver = app.path();
    let base = resolver
        .document_dir()
        .ok()
        .or_else(|| resolver.home_dir().ok())
        .or_else(|| resolver.app_data_dir().ok())
        .ok_or_else(|| "No se pudo determinar una carpeta para la bóveda".to_string())?;

    Ok(base.join("Pencil").to_string_lossy().to_string())
}

#[tauri::command]
pub fn set_active_vault(
    app: AppHandle,
    state: State<'_, AppState>,
    vault_root: String,
) -> Result<ActiveVault, String> {
    let requested = PathBuf::from(&vault_root);
    let created = !requested.exists();

    fs::create_dir_all(&requested).map_err(|e| e.to_string())?;
    let canonical = fs::canonicalize(&requested).map_err(|e| e.to_string())?;
    if !canonical.is_dir() {
        return Err("La ruta seleccionada no es una carpeta".to_string());
    }

    {
        let mut guard = state.vault.lock().map_err(|_| lock_error())?;
        *guard = Some(canonical.clone());
    }

    {
        let mut guard = state.watcher.lock().map_err(|_| lock_error())?;
        *guard = None;
        match watcher::start(app, canonical.clone(), state.last_write_ms.clone()) {
            Ok(watcher) => *guard = Some(watcher),
            Err(error) => eprintln!("Pencil: watcher no disponible: {error}"),
        }
    }

    Ok(ActiveVault {
        root: canonical.to_string_lossy().to_string(),
        created,
    })
}

#[tauri::command]
pub fn get_active_vault(state: State<'_, AppState>) -> Result<Option<String>, String> {
    Ok(state
        .vault
        .lock()
        .map_err(|_| lock_error())?
        .as_ref()
        .map(|path| path.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn load_vault_snapshot(state: State<'_, AppState>) -> Result<VaultSnapshot, String> {
    let root = active_root(&state)?;
    let mut files = Vec::new();
    let mut folders = Vec::new();

    walk_vault(&root, &root, &mut files, &mut folders)?;

    files.sort_by(|a, b| a.path.to_lowercase().cmp(&b.path.to_lowercase()));
    folders.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    folders.dedup();

    Ok(VaultSnapshot {
        files,
        folders,
        storylines: read_storylines(&root),
    })
}

/// Read only the Markdown files reported by the filesystem watcher. Missing
/// paths are returned as removals so the renderer can patch its note index
/// without reading the whole vault again.
#[tauri::command]
pub fn load_vault_changes(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> Result<VaultChanges, String> {
    let root = active_root(&state)?;
    let mut files = Vec::new();
    let mut removed = Vec::new();
    let mut storylines = None;

    for requested in paths {
        let rel = match normalize_relative(&requested) {
            Ok(path) => path.to_string_lossy().replace('\\', "/"),
            Err(_) => continue,
        };

        if rel == STORYLINES_FILE {
            storylines = Some(read_storylines(&root));
            continue;
        }

        let target = match resolve_safe(&root, &rel, false) {
            Ok(path) => path,
            Err(_) => {
                removed.push(rel);
                continue;
            }
        };

        let is_markdown = rel.to_ascii_lowercase().ends_with(".md");
        if is_markdown && target.is_file() {
            let meta = match fs::metadata(&target) {
                Ok(meta) if meta.len() <= MAX_FILE_BYTES => meta,
                _ => {
                    removed.push(rel);
                    continue;
                }
            };
            match fs::read_to_string(&target) {
                Ok(raw_content) => files.push(StoredFileRecord {
                    path: rel,
                    raw_content,
                    updated_at: modified_ms(&meta),
                }),
                Err(_) => removed.push(rel),
            }
        } else {
            removed.push(rel);
        }
    }

    Ok(VaultChanges {
        files,
        removed,
        storylines,
    })
}

fn attachment_mime_and_ext(relative_path: &str) -> Option<(&'static str, String)> {
    let ext = Path::new(relative_path)
        .extension()?
        .to_string_lossy()
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "avif" => "image/avif",
        "pdf" => "application/pdf",
        "txt" => "text/plain",
        _ => return None,
    };
    Some((mime, ext))
}

#[tauri::command]
pub fn read_vault_attachment(
    state: State<'_, AppState>,
    relative_path: String,
) -> Result<AttachmentData, String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};

    let Some((mime, _)) = attachment_mime_and_ext(&relative_path) else {
        return Err("Tipo de adjunto no permitido".to_string());
    };
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, false)?;
    if !target.is_file() {
        return Err("El adjunto no existe".to_string());
    }
    let meta = fs::metadata(&target).map_err(|e| e.to_string())?;
    if meta.len() > MAX_ATTACHMENT_BYTES {
        return Err("El adjunto supera el límite de 15 MB".to_string());
    }
    let bytes = fs::read(&target).map_err(|e| e.to_string())?;
    Ok(AttachmentData {
        mime: mime.to_string(),
        data_base64: STANDARD.encode(bytes),
    })
}

fn sanitize_attachment_name(file_name: &str) -> Option<(String, String)> {
    let base = Path::new(file_name)
        .file_name()
        .map(|name| name.to_string_lossy().to_string())?;
    let ext = Path::new(&base)
        .extension()
        .map(|value| value.to_string_lossy().to_ascii_lowercase())?;
    let (_, allowed_ext) = attachment_mime_and_ext(&format!("x.{ext}"))?;
    let stem = Path::new(&base)
        .file_stem()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "imagen".to_string());
    let mut clean: String = stem
        .chars()
        .map(|ch| {
            if ch.is_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '-'
            }
        })
        .collect();
    while clean.contains("--") {
        clean = clean.replace("--", "-");
    }
    let clean = clean.trim_matches('-').to_lowercase();
    let fallback = if clean.is_empty() {
        "imagen".to_string()
    } else {
        clean.chars().take(60).collect()
    };
    Some((fallback, allowed_ext))
}

#[tauri::command]
pub fn save_vault_attachment(
    state: State<'_, AppState>,
    file_name: String,
    data_base64: String,
) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};

    let Some((stem, ext)) = sanitize_attachment_name(&file_name) else {
        return Err("Formato de imagen no permitido".to_string());
    };
    let payload = data_base64
        .rsplit_once(',')
        .map(|(_, tail)| tail)
        .unwrap_or(data_base64.as_str())
        .trim();
    let bytes = STANDARD
        .decode(payload)
        .map_err(|_| "La imagen no tiene una codificación válida".to_string())?;
    if bytes.is_empty() {
        return Err("La imagen está vacía".to_string());
    }
    if bytes.len() as u64 > MAX_ATTACHMENT_BYTES {
        return Err("La imagen supera el límite de 15 MB".to_string());
    }

    let root = active_root(&state)?;
    let canonical_root = fs::canonicalize(&root).map_err(|e| e.to_string())?;
    let folder = canonical_root.join(ATTACHMENTS_FOLDER);
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let mut index = 0u32;
    let relative = loop {
        let candidate = if index == 0 {
            format!("{stem}.{ext}")
        } else {
            format!("{stem}-{index}.{ext}")
        };
        let relative_path = format!("{ATTACHMENTS_FOLDER}/{candidate}");
        let target = resolve_safe(&root, &relative_path, true)?;
        if !target.exists() {
            atomic_write(&target, &bytes)?;
            break relative_path;
        }
        index += 1;
        if index > 9999 {
            return Err("No se pudo asignar un nombre al adjunto".to_string());
        }
    };

    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(relative)
}

#[tauri::command]
pub fn write_vault_file(
    state: State<'_, AppState>,
    relative_path: String,
    content: String,
) -> Result<u64, String> {
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, true)?;

    if target.is_dir() {
        return Err("La ruta corresponde a una carpeta".to_string());
    }
    if content.len() as u64 > MAX_FILE_BYTES {
        return Err("El archivo supera el límite de 10 MB".to_string());
    }

    atomic_write(&target, content.as_bytes())?;
    let now = now_ms();
    state.last_write_ms.store(now, Ordering::Relaxed);
    Ok(now)
}

#[tauri::command]
pub fn delete_vault_file(state: State<'_, AppState>, relative_path: String) -> Result<(), String> {
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, false)?;

    if !target.is_file() {
        return Err("El archivo no existe".to_string());
    }

    fs::remove_file(&target).map_err(|e| e.to_string())?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn rename_vault_entry(
    state: State<'_, AppState>,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    let root = active_root(&state)?;
    let source = resolve_safe(&root, &old_path, false)?;
    let destination = resolve_safe(&root, &new_path, true)?;

    if !source.exists() {
        return Err("El origen no existe".to_string());
    }
    if destination.exists() {
        return Err("El destino ya existe".to_string());
    }

    fs::rename(&source, &destination).map_err(|e| e.to_string())?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn create_vault_folder(
    state: State<'_, AppState>,
    relative_path: String,
) -> Result<(), String> {
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, true)?;

    if target.exists() && !target.is_dir() {
        return Err("Ya existe un archivo con ese nombre".to_string());
    }

    fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn delete_vault_folder(
    state: State<'_, AppState>,
    relative_path: String,
) -> Result<(), String> {
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, false)?;

    if !target.is_dir() {
        return Err("La carpeta no existe".to_string());
    }

    fs::remove_dir_all(&target).map_err(|e| e.to_string())?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn save_storylines_index(
    state: State<'_, AppState>,
    storylines: Vec<Storyline>,
) -> Result<(), String> {
    let root = active_root(&state)?;
    write_storylines(&root, &storylines)?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

/// Replace the visible contents of the active vault. Hidden entries such as
/// `.git` are deliberately preserved. Used by "restore demo vault" and by a
/// full backup import, always after an explicit confirmation in the UI.
#[tauri::command]
pub fn replace_vault_contents(
    state: State<'_, AppState>,
    files: Vec<StoredFileRecord>,
    folders: Vec<String>,
    storylines: Vec<Storyline>,
) -> Result<(), String> {
    let root = active_root(&state)?;

    for entry in fs::read_dir(&root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }

        let path = entry.path();
        let file_type = entry.file_type().map_err(|e| e.to_string())?;
        if file_type.is_dir() {
            fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
        } else if file_type.is_file() {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
    }

    let _ = fs::remove_file(root.join(STORYLINES_FILE));

    for folder in folders {
        let target = resolve_safe(&root, &folder, true)?;
        fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    }

    for file in files {
        let target = resolve_safe(&root, &file.path, true)?;
        atomic_write(&target, file.raw_content.as_bytes())?;
    }

    write_storylines(&root, &storylines)?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn reveal_vault_entry(state: State<'_, AppState>, relative_path: String) -> Result<(), String> {
    let root = active_root(&state)?;
    let target = resolve_safe(&root, &relative_path, false)?;

    if !target.exists() {
        return Err("El elemento no existe".to_string());
    }

    tauri_plugin_opener::reveal_item_in_dir(&target).map_err(|e| e.to_string())
}

pub(crate) fn is_recent_self_write(last_write_ms: &std::sync::atomic::AtomicU64) -> bool {
    let last = last_write_ms.load(Ordering::Relaxed);
    last > 0 && now_ms().saturating_sub(last) < LAST_WRITE_WINDOW_MS
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_traversal_and_absolute_paths() {
        assert!(normalize_relative("../outside.md").is_err());
        assert!(normalize_relative("folder/../../outside.md").is_err());
        assert!(normalize_relative("/etc/passwd").is_err());
        assert!(normalize_relative(".git/config").is_err());
    }

    #[test]
    fn accepts_normal_relative_paths() {
        let path = normalize_relative("folder/sub/note.md").unwrap();
        assert_eq!(path, PathBuf::from("folder/sub/note.md"));
    }

    #[test]
    fn relative_paths_use_forward_slashes() {
        let root = Path::new("/tmp/vault");
        let path = Path::new("/tmp/vault/folder/note.md");
        assert_eq!(relative_path(root, path), "folder/note.md");
    }
}
