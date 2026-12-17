use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};

use crate::commands::vault::atomic_write;

// The history lives in the application data folder, not inside the vault, so
// the user's Markdown tree stays clean and backups never include snapshots.
const HISTORY_DIR: &str = "history";
const MAX_PER_NOTE: usize = 20;
const MAX_TOTAL: usize = 500;
const MAX_TOTAL_BYTES: u64 = 50 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES: u64 = 10 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistorySnapshot {
    pub id: String,
    pub path: String,
    pub title: String,
    pub saved_at: u64,
    pub size_bytes: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn history_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No se pudo determinar la carpeta de datos: {e}"))?;
    let dir = base.join(HISTORY_DIR);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty()
        || id.starts_with('.')
        || !id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
    {
        return Err("Identificador de instantánea no válido".to_string());
    }
    Ok(())
}

fn content_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.md"))
}

fn meta_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.json"))
}

fn read_meta(dir: &Path, id: &str) -> Option<HistorySnapshot> {
    let raw = fs::read_to_string(meta_path(dir, id)).ok()?;
    serde_json::from_str::<HistorySnapshot>(&raw).ok()
}

fn list_metas(dir: &Path) -> Vec<HistorySnapshot> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut metas = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
            continue;
        }
        let Some(id) = path.file_stem().and_then(|stem| stem.to_str()) else {
            continue;
        };
        if validate_id(id).is_err() {
            continue;
        }
        if let Some(meta) = read_meta(dir, id) {
            metas.push(meta);
        }
    }
    metas
}

fn remove_snapshot(dir: &Path, id: &str) {
    let _ = fs::remove_file(content_path(dir, id));
    let _ = fs::remove_file(meta_path(dir, id));
}

/// Apply the retention policy: newest first, at most 20 per note, 500 total
/// and 50 MB overall. Older snapshots are removed from disk.
fn prune(dir: &Path) {
    let metas = list_metas(dir);
    let known: HashSet<String> = metas.iter().map(|meta| meta.id.clone()).collect();

    // Remove orphaned content files left behind by a failed metadata write.
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("md") {
                continue;
            }
            if let Some(id) = path.file_stem().and_then(|stem| stem.to_str()) {
                if !known.contains(id) {
                    let _ = fs::remove_file(&path);
                }
            }
        }
    }

    let mut metas = metas;
    metas.sort_by(|a, b| b.saved_at.cmp(&a.saved_at));

    let mut per_path: HashMap<String, usize> = HashMap::new();
    let mut total_bytes: u64 = 0;
    let mut kept = 0usize;

    for meta in metas {
        let count = per_path.entry(meta.path.clone()).or_insert(0);
        let fits = *count < MAX_PER_NOTE
            && kept < MAX_TOTAL
            && total_bytes.saturating_add(meta.size_bytes) <= MAX_TOTAL_BYTES;

        if fits {
            *count += 1;
            kept += 1;
            total_bytes = total_bytes.saturating_add(meta.size_bytes);
        } else {
            remove_snapshot(dir, &meta.id);
        }
    }
}

pub(crate) fn save_snapshot(
    dir: &Path,
    relative_path: &str,
    title: &str,
    content: &str,
) -> Result<HistorySnapshot, String> {
    if content.len() as u64 > MAX_SNAPSHOT_BYTES {
        return Err("La nota supera el límite de 10 MB para el historial".to_string());
    }

    // Avoid storing the same content twice in a row for the same note.
    let mut existing = list_metas(dir);
    existing.sort_by(|a, b| b.saved_at.cmp(&a.saved_at));
    if let Some(latest) = existing
        .iter()
        .find(|meta| meta.path == relative_path && meta.size_bytes == content.len() as u64)
    {
        if fs::read_to_string(content_path(dir, &latest.id))
            .map(|stored| stored == content)
            .unwrap_or(false)
        {
            return Ok(latest.clone());
        }
    }

    let saved_at = now_ms();
    let base_id = format!("{saved_at}");
    let mut id = base_id.clone();
    let mut counter = 1;
    while content_path(dir, &id).exists() || meta_path(dir, &id).exists() {
        counter += 1;
        id = format!("{base_id}-{counter}");
    }

    atomic_write(&content_path(dir, &id), content.as_bytes())?;

    let meta = HistorySnapshot {
        id: id.clone(),
        path: relative_path.to_string(),
        title: title.to_string(),
        saved_at,
        size_bytes: content.len() as u64,
    };
    let raw = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    atomic_write(&meta_path(dir, &id), raw.as_bytes())?;

    prune(dir);
    Ok(meta)
}

pub(crate) fn list_snapshots(dir: &Path) -> Vec<HistorySnapshot> {
    let mut metas = list_metas(dir);
    metas.sort_by(|a, b| b.saved_at.cmp(&a.saved_at));
    metas
}

pub(crate) fn read_snapshot(dir: &Path, id: &str) -> Result<String, String> {
    validate_id(id)?;
    fs::read_to_string(content_path(dir, id)).map_err(|e| e.to_string())
}

pub(crate) fn delete_snapshot(dir: &Path, id: &str) -> Result<(), String> {
    validate_id(id)?;
    remove_snapshot(dir, id);
    Ok(())
}

pub(crate) fn clear_history_dir(dir: &Path) -> Result<(), String> {
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if path.is_file() {
            let _ = fs::remove_file(path);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn save_history_snapshot(
    app: AppHandle,
    relative_path: String,
    title: String,
    content: String,
) -> Result<HistorySnapshot, String> {
    let dir = history_dir(&app)?;
    save_snapshot(&dir, &relative_path, &title, &content)
}

#[tauri::command]
pub fn list_history_snapshots(app: AppHandle) -> Result<Vec<HistorySnapshot>, String> {
    let dir = history_dir(&app)?;
    Ok(list_snapshots(&dir))
}

#[tauri::command]
pub fn read_history_snapshot(app: AppHandle, id: String) -> Result<String, String> {
    let dir = history_dir(&app)?;
    read_snapshot(&dir, &id)
}

#[tauri::command]
pub fn delete_history_snapshot(app: AppHandle, id: String) -> Result<(), String> {
    let dir = history_dir(&app)?;
    delete_snapshot(&dir, &id)
}

#[tauri::command]
pub fn clear_history(app: AppHandle) -> Result<(), String> {
    let dir = history_dir(&app)?;
    clear_history_dir(&dir)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "pencil-history-test-{}-{}-{}",
            label,
            std::process::id(),
            now_ms()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn snapshot_ids_cannot_escape_the_history_folder() {
        assert!(validate_id("../etc").is_err());
        assert!(validate_id("a/b").is_err());
        assert!(validate_id(".env").is_err());
        assert!(validate_id("1700000000000-2").is_ok());
    }

    #[test]
    fn saves_reads_and_deletes_a_snapshot() {
        let dir = temp_dir("basic");
        let meta = save_snapshot(&dir, "notes/a.md", "A", "contenido").unwrap();
        assert_eq!(read_snapshot(&dir, &meta.id).unwrap(), "contenido");
        assert_eq!(list_snapshots(&dir).len(), 1);

        delete_snapshot(&dir, &meta.id).unwrap();
        assert!(list_snapshots(&dir).is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn identical_content_is_not_saved_twice() {
        let dir = temp_dir("dedupe");
        let first = save_snapshot(&dir, "notes/a.md", "A", "igual").unwrap();
        let second = save_snapshot(&dir, "notes/a.md", "A", "igual").unwrap();
        assert_eq!(first.id, second.id);
        assert_eq!(list_snapshots(&dir).len(), 1);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn retention_keeps_twenty_snapshots_per_note() {
        let dir = temp_dir("retention");
        for index in 0..25 {
            let content = format!("version {index}");
            save_snapshot(&dir, "notes/a.md", "A", &content).unwrap();
        }
        assert_eq!(list_snapshots(&dir).len(), MAX_PER_NOTE);

        let _ = fs::remove_dir_all(&dir);
    }
}
