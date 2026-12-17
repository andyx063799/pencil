use keyring::Entry;

const KEYRING_SERVICE: &str = "com.loomvault.desktop";

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, account).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_set(account: String, secret: String) -> Result<(), String> {
    entry(&account)?
        .set_password(&secret)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_get(account: String) -> Result<String, String> {
    entry(&account)?.get_password().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_delete(account: String) -> Result<(), String> {
    match entry(&account)?.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}
