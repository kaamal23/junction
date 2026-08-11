//! Junction native shell.
//!
//! Deliberately tiny. The shell owns exactly four things the WebView cannot do
//! safely on its own: SQLite, the OS keychain, writing generated media to disk,
//! and an HTTP passthrough so LAN calls are not blocked by WebView CORS.
//! Everything else is TypeScript. If you find yourself adding business logic
//! here, it belongs in `src/lib/core` instead.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::Manager;

const KEYRING_SERVICE: &str = "dev.junction.app";

#[derive(Debug, Serialize, Deserialize)]
pub struct SavedMedia {
    pub path: String,
    pub bytes: usize,
}

/// Store an API key in the OS keychain. Keys never touch the database.
#[tauri::command]
fn set_secret(backend_id: String, secret: String) -> Result<(), String> {
    keyring::Entry::new(KEYRING_SERVICE, &backend_id)
        .map_err(|e| e.to_string())?
        .set_password(&secret)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_secret(backend_id: String) -> Result<Option<String>, String> {
    match keyring::Entry::new(KEYRING_SERVICE, &backend_id) {
        Ok(entry) => match entry.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        },
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn delete_secret(backend_id: String) -> Result<(), String> {
    match keyring::Entry::new(KEYRING_SERVICE, &backend_id) {
        Ok(entry) => match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        },
        Err(e) => Err(e.to_string()),
    }
}

/// Is this a plain filename with no path traversal in it?
fn is_safe_filename(name: &str) -> bool {
    !name.is_empty()
        && !name.contains("..")
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

/// Write generated media to the app data dir and return its path.
/// The DB only ever stores this path, never the bytes.
#[tauri::command]
fn save_media(
    app: tauri::AppHandle,
    filename: String,
    bytes: Vec<u8>,
) -> Result<SavedMedia, String> {
    if !is_safe_filename(&filename) {
        return Err("invalid filename".into());
    }

    let dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("media");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let path = dir.join(&filename);
    let len = bytes.len();
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;

    Ok(SavedMedia {
        path: path.to_string_lossy().into_owned(),
        bytes: len,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![
            set_secret,
            get_secret,
            delete_secret,
            save_media
        ])
        .run(tauri::generate_context!())
        .expect("error while running Junction");
}

#[cfg(test)]
mod tests {
    use super::is_safe_filename;

    #[test]
    fn rejects_traversal() {
        assert!(is_safe_filename("image-01.png"));
        assert!(!is_safe_filename("../secrets.png"));
        assert!(!is_safe_filename("sub/dir.png"));
        assert!(!is_safe_filename(""));
    }
}
