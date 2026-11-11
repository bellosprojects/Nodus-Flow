use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

use crate::sidecar::protocol::PluginManifest;
use super::signature::verify_plugin;

#[derive(Serialize)]
pub struct InstalledPlugin {
    pub manifest: PluginManifest,
    pub dir: String,
}

fn plugins_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("app_data_dir: {e}"))
        .map(|p| p.join("plugins"))
}

#[tauri::command]
pub async fn plugin_scan_installed(
    app: tauri::AppHandle,
) -> Result<Vec<InstalledPlugin>, String> {
    let root = plugins_root(&app)?;

    let mut out = Vec::new();
    let entries = match std::fs::read_dir(&root) {
        Ok(e) => e,
        Err(_) => return Ok(out), // primera ejecución, directorio no existe
    };

    for entry in entries.flatten() {
        let plugin_dir = entry.path();
        if !plugin_dir.is_dir() {
            continue;
        }

        let manifest_path = plugin_dir.join("manifest.json");
        if !manifest_path.exists() {
            continue;
        }

        let manifest_text = match std::fs::read_to_string(&manifest_path) {
            Ok(t) => t,
            Err(e) => {
                eprintln!("[plugin] skip {:?} (manifest read: {e})", plugin_dir);
                continue;
            }
        };
        let manifest: PluginManifest = match serde_json::from_str(&manifest_text) {
            Ok(m) => m,
            Err(e) => {
                eprintln!("[plugin] skip {:?} (manifest parse: {e})", plugin_dir);
                continue;
            }
        };

        // El directorio debe llamarse igual que el id del manifest.
        if entry.file_name().to_string_lossy() != manifest.id {
            eprintln!(
                "[plugin] skip {:?} (directory name != manifest.id '{}')",
                plugin_dir, manifest.id
            );
            continue;
        }

        if let Err(e) = verify_plugin(&plugin_dir) {
            eprintln!("[plugin] skip {} (signature: {e})", manifest.id);
            continue;
        }

        out.push(InstalledPlugin {
            manifest,
            dir: plugin_dir.to_string_lossy().to_string(),
        });
    }

    Ok(out)
}