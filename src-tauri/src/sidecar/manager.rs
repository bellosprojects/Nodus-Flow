use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::Instant;

use tokio::net::tcp::OwnedWriteHalf;
use tokio::sync::oneshot;
use tauri_plugin_shell::process::CommandChild;

use super::framing::FrameData;
use super::protocol::PluginManifest;

pub struct PendingSpawn {
    pub tx: oneshot::Sender<(
        PluginManifest,
        tokio::net::tcp::OwnedWriteHalf,
        tokio::net::tcp::OwnedReadHalf,
    )>,
}

pub struct ActiveSidecar {
    pub node_id: String,
    pub plugin_id: String,
    pub manifest: PluginManifest,
    pub child: Mutex<Option<CommandChild>>,
    pub writer: tokio::sync::Mutex<OwnedWriteHalf>,
    pub pending_frames: Mutex<HashMap<u32, oneshot::Sender<FrameData>>>,
    pub next_req_id: AtomicU32,
    pub last_seen: Mutex<Instant>,
    pub exited: std::sync::atomic::AtomicBool,
}

impl ActiveSidecar {
    pub fn next_req_id(&self) -> u32 {
        self.next_req_id.fetch_add(1, Ordering::Relaxed)
    }
}

pub fn spawn_watchdog(sidecar: std::sync::Arc<ActiveSidecar>) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(5));
        loop {
            interval.tick().await;

            if sidecar.exited.load(Ordering::SeqCst) {
                return;
            }

            let idle = {
                let last = *sidecar.last_seen.lock().unwrap();
                last.elapsed()
            };

            if idle > std::time::Duration::from_secs(30) {
                eprintln!(
                    "[host] watchdog: sidecar {} unresponsive for {:?}, killing",
                    sidecar.node_id, idle
                );
                sidecar.exited.store(true, Ordering::SeqCst);
                if let Some(child) = sidecar.child.lock().unwrap().take() {
                    let _ = child.kill();
                }
                return;
            }

            let ts = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            let mut writer = sidecar.writer.lock().await;
            if super::framing::write_ping(&mut *writer, ts).await.is_err() {
                return;
            }
        }
    });
}

pub struct SidecarManager {
    pub listener_port: u16,
    pub pending_spawns: Mutex<HashMap<String, PendingSpawn>>,
    pub active: Mutex<HashMap<String, std::sync::Arc<ActiveSidecar>>>,
}