use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::Ordering,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::State;

use crate::{
    commands::vault::{atomic_write, resolve_safe},
    AppState,
};

/// Hidden folder inside the vault where deleted entries are kept so the
/// explorer, search, graph and watcher never see them.
pub(crate) const TRASH_DIR: &str = ".pencil-trash";
const META_FILE: &str = "meta.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashEntry {
    pub id: String,
    pub relative_path: String,
    pub name: String,
    /// `file` or `folder`.
    pub kind: String,
    pub deleted_at: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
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

fn trash_root(root: &Path) -> PathBuf {
    root.join(TRASH_DIR)
}

fn slug(value: &str) -> String {
    let mut out = String::new();
    for ch in value.chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            out.push(ch.to_ascii_lowercase());
        } else if ch == ' ' || ch == '.' {
            out.push('-');
        }
        if out.len() >= 24 {
            break;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "elemento".to_string()
    } else {
        trimmed
    }
}

/// Entry ids are folder names inside `.pencil-trash`, so they must never be
/// able to escape that folder.
fn validate_entry_id(id: &str) -> Result<(), String> {
    if id.is_empty()
        || id.starts_with('.')
        || !id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
    {
        return Err("Identificador de papelera no válido".to_string());
    }
    Ok(())
}

fn read_entry(root: &Path, id: &str) -> Result<TrashEntry, String> {
    validate_entry_id(id)?;
    let meta_path = trash_root(root).join(id).join(META_FILE);
    let raw = fs::read_to_string(&meta_path).map_err(|e| e.to_string())?;
    serde_json::from_str::<TrashEntry>(&raw).map_err(|e| e.to_string())
}

fn write_entry_meta(entry_dir: &Path, entry: &TrashEntry) -> Result<(), String> {
    let raw = serde_json::to_string_pretty(entry).map_err(|e| e.to_string())?;
    atomic_write(&entry_dir.join(META_FILE), raw.as_bytes())
}

pub(crate) fn move_to_trash(root: &Path, relative_path: &str) -> Result<TrashEntry, String> {
    let source = resolve_safe(root, relative_path, false)?;

    if !source.exists() {
        return Err("El elemento que intentas eliminar no existe".to_string());
    }

    let kind = if source.is_dir() {
        "folder"
    } else if source.is_file() {
        "file"
    } else {
        return Err("Solo se pueden mover archivos o carpetas a la papelera".to_string());
    };

    let name = source
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .ok_or_else(|| "El elemento no tiene un nombre válido".to_string())?;

    let deleted_at = now_ms();
    let trash = trash_root(root);
    fs::create_dir_all(&trash).map_err(|e| e.to_string())?;

    let base_id = format!("{}-{}", deleted_at, slug(&name));
    let mut id = base_id.clone();
    let mut counter = 1;
    while trash.join(&id).exists() {
        counter += 1;
        id = format!("{base_id}-{counter}");
    }

    let entry_dir = trash.join(&id);
    fs::create_dir_all(&entry_dir).map_err(|e| e.to_string())?;
    let stored = entry_dir.join(&name);

    if let Err(error) = fs::rename(&source, &stored) {
        let _ = fs::remove_dir_all(&entry_dir);
        return Err(error.to_string());
    }

    let entry = TrashEntry {
        id,
        relative_path: relative_path.replace('\\', "/"),
        name,
        kind: kind.to_string(),
        deleted_at,
    };

    if let Err(error) = write_entry_meta(&entry_dir, &entry) {
        // Roll back so the vault never loses an entry without metadata.
        let _ = fs::rename(&stored, &source);
        let _ = fs::remove_dir_all(&entry_dir);
        return Err(error);
    }

    Ok(entry)
}

pub(crate) fn list_trash(root: &Path) -> Result<Vec<TrashEntry>, String> {
    let trash = trash_root(root);
    if !trash.is_dir() {
        return Ok(Vec::new());
    }

    let mut entries = Vec::new();
    for item in fs::read_dir(&trash).map_err(|e| e.to_string())? {
        let item = item.map_err(|e| e.to_string())?;
        if !item.file_type().map_err(|e| e.to_string())?.is_dir() {
            continue;
        }
        let meta_path = item.path().join(META_FILE);
        if let Ok(raw) = fs::read_to_string(meta_path) {
            if let Ok(entry) = serde_json::from_str::<TrashEntry>(&raw) {
                entries.push(entry);
            }
        }
    }

    entries.sort_by(|a, b| b.deleted_at.cmp(&a.deleted_at));
    Ok(entries)
}

pub(crate) fn restore_from_trash(root: &Path, id: &str) -> Result<(), String> {
    let entry = read_entry(root, id)?;
    let entry_dir = trash_root(root).join(id);
    let stored = entry_dir.join(&entry.name);

    if !stored.exists() {
        return Err("El elemento ya no está en la papelera".to_string());
    }

    let destination = resolve_safe(root, &entry.relative_path, true)?;
    if destination.exists() {
        return Err("Ya existe un elemento en la ruta original".to_string());
    }

    fs::rename(&stored, &destination).map_err(|e| e.to_string())?;
    fs::remove_dir_all(&entry_dir).map_err(|e| e.to_string())?;
    Ok(())
}

pub(crate) fn empty_trash_root(root: &Path) -> Result<(), String> {
    let trash = trash_root(root);
    if trash.exists() {
        fs::remove_dir_all(&trash).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn trash_vault_entry(
    state: State<'_, AppState>,
    relative_path: String,
) -> Result<TrashEntry, String> {
    let root = active_root(&state)?;
    let entry = move_to_trash(&root, &relative_path)?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(entry)
}

#[tauri::command]
pub fn list_trash_entries(state: State<'_, AppState>) -> Result<Vec<TrashEntry>, String> {
    let root = active_root(&state)?;
    list_trash(&root)
}

#[tauri::command]
pub fn restore_trash_entry(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let root = active_root(&state)?;
    restore_from_trash(&root, &id)?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn empty_trash(state: State<'_, AppState>) -> Result<(), String> {
    let root = active_root(&state)?;
    empty_trash_root(&root)?;
    state.last_write_ms.store(now_ms(), Ordering::Relaxed);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "pencil-trash-test-{}-{}-{}",
            label,
            std::process::id(),
            now_ms()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn entry_ids_cannot_escape_the_trash_folder() {
        assert!(validate_entry_id("../outside").is_err());
        assert!(validate_entry_id("a/b").is_err());
        assert!(validate_entry_id(".hidden").is_err());
        assert!(validate_entry_id("").is_err());
        assert!(validate_entry_id("123-note").is_ok());
    }

    #[test]
    fn slug_is_filesystem_friendly() {
        assert_eq!(slug("Mi Nota.md"), "mi-nota-md");
        assert_eq!(slug("***"), "elemento");
    }

    #[test]
    fn moves_and_restores_a_file() {
        let root = temp_root("file");
        fs::create_dir_all(root.join("notes")).unwrap();
        fs::write(root.join("notes/a.md"), "hola").unwrap();

        let entry = move_to_trash(&root, "notes/a.md").unwrap();
        assert!(!root.join("notes/a.md").exists());
        assert!(root.join(TRASH_DIR).join(&entry.id).join("a.md").exists());
        assert_eq!(list_trash(&root).unwrap().len(), 1);

        restore_from_trash(&root, &entry.id).unwrap();
        assert_eq!(fs::read_to_string(root.join("notes/a.md")).unwrap(), "hola");
        assert!(list_trash(&root).unwrap().is_empty());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn moves_and_restores_a_folder_tree() {
        let root = temp_root("folder");
        fs::create_dir_all(root.join("notes/drafts")).unwrap();
        fs::write(root.join("notes/drafts/a.md"), "borrador").unwrap();

        let entry = move_to_trash(&root, "notes/drafts").unwrap();
        assert_eq!(entry.kind, "folder");
        assert!(!root.join("notes/drafts").exists());

        restore_from_trash(&root, &entry.id).unwrap();
        assert_eq!(
            fs::read_to_string(root.join("notes/drafts/a.md")).unwrap(),
            "borrador"
        );

        let _ = fs::remove_dir_all(&root);
    }
}
