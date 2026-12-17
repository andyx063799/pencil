use std::sync::{atomic::AtomicU64, Arc, Mutex};

pub mod commands;
pub mod gpu;
pub mod watcher;

#[derive(Default)]
pub struct AppState {
    /// The canonical path of the vault currently open. All native commands
    /// operate relative to this path and never accept arbitrary absolute paths.
    pub vault: Mutex<Option<std::path::PathBuf>>,
    /// Keeps the notify watcher alive while a vault is open.
    pub watcher: Mutex<Option<watcher::VaultWatcher>>,
    /// Timestamp of the last write made by Pencil, used to ignore our own
    /// file-system events and avoid unnecessary full-vault reloads.
    pub last_write_ms: Arc<AtomicU64>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Must run before the WebKitGTK web process is created.
    gpu::apply_startup_policy();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                // The window is frameless by design. Never let a state file from
                // an older decorated build restore the native title bar.
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED
                        | tauri_plugin_window_state::StateFlags::FULLSCREEN,
                )
                .build(),
        )
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::vault::get_default_vault_root,
            commands::vault::set_active_vault,
            commands::vault::get_active_vault,
            commands::vault::load_vault_snapshot,
            commands::vault::load_vault_changes,
            commands::vault::read_vault_attachment,
            commands::vault::save_vault_attachment,
            commands::vault::write_vault_file,
            commands::vault::delete_vault_file,
            commands::vault::rename_vault_entry,
            commands::vault::create_vault_folder,
            commands::vault::delete_vault_folder,
            commands::vault::save_storylines_index,
            commands::vault::replace_vault_contents,
            commands::vault::reveal_vault_entry,
            commands::trash::trash_vault_entry,
            commands::trash::list_trash_entries,
            commands::trash::restore_trash_entry,
            commands::trash::empty_trash,
            commands::history::save_history_snapshot,
            commands::history::list_history_snapshots,
            commands::history::read_history_snapshot,
            commands::history::delete_history_snapshot,
            commands::history::clear_history,
            commands::keychain::secret_set,
            commands::keychain::secret_get,
            commands::keychain::secret_delete,
            commands::fonts::list_system_fonts,
            gpu::get_gpu_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Pencil");
}
