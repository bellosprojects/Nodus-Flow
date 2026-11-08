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

pub struct SidecarManager {
    pub listener_port: u16,
    pub pending_spawns: Mutex<HashMap<String, PendingSpawn>>,
    pub active: Mutex<HashMap<String, std::sync::Arc<ActiveSidecar>>>,
}