use std::sync::Arc;
use tauri::AppHandle;
use tokio::net::TcpListener;

use super::framing::{read_message, Incoming};
use super::manager::SidecarManager;
use super::protocol::PluginToHost;

pub async fn run_listener(
    listener: TcpListener,
    manager: Arc<SidecarManager>,
    _app: AppHandle,
) {
    loop {
        let (stream, peer) = match listener.accept().await {
            Ok(x) => x,
            Err(e) => { eprintln!("[host] accept error: {e}"); continue; }
        };
        let manager = manager.clone();
        tokio::spawn(async move {
            if let Err(e) = handle_connection(stream, manager).await {
                eprintln!("[host] connection from {peer} failed: {e}");
            }
        });
    }
}

async fn handle_connection(
    mut stream: tokio::net::TcpStream,
    manager: Arc<SidecarManager>,
) -> std::io::Result<()> {
    // 1. Read hello (must be JSON)
    let msg = read_message(&mut stream).await?;
    let hello = match msg {
        Incoming::Json(v) => serde_json::from_value::<PluginToHost>(v).ok(),
        _ => None,
    };
    let (token, manifest) = match hello {
        Some(PluginToHost::Hello { token, manifest, protocol_version }) => {
            if protocol_version != super::protocol::PROTOCOL_VERSION {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::InvalidData,
                    format!("protocol mismatch: runner={protocol_version}"),
                ));
            }
            (token, manifest)
        }
        _ => return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData, "expected hello",
        )),
    };

    // 2. Resolve pending spawn
    let pending = {
        let mut map = manager.pending_spawns.lock().unwrap();
        map.remove(&token)
    };
    let Some(pending) = pending else {
        return Err(std::io::Error::new(
            std::io::ErrorKind::NotFound, "unknown token",
        ));
    };

    // 3. Split stream, hand both halves to the awaiting spawn_plugin
    let (read_half, write_half) = stream.into_split();
    pending.tx.send((manifest, write_half, read_half)).ok();

    Ok(())
}