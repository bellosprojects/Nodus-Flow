use std::sync::Arc;
use std::time::Duration;
use base64::Engine;
use tauri::{Manager, State};
use tokio::sync::oneshot;
use tauri::Emitter;
use tauri_plugin_shell::ShellExt;

use super::manager::{ActiveSidecar, PendingSpawn, SidecarManager};
use super::framing::{read_message, write_json, write_pong, Incoming};
use super::protocol::{HostToPlugin, PluginManifest, PluginToHost};

const MAX_LINES_PER_SEC: u64 = 100;
const MAX_LINE_LEN: usize = 4096;

#[tauri::command]
pub async fn plugin_spawn(
    app: tauri::AppHandle,
    manager: State<'_, Arc<SidecarManager>>,
    node_id: String,
    plugin_id: String,
    plugin_dir: String,
    props: serde_json::Value
) -> Result<PluginManifest, String> {

    let root = app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("plugins");

    let canonical_root = std::fs::canonicalize(&root).map_err(|e| e.to_string())?;
    let canonical_plugin = std::fs::canonicalize(&plugin_dir).map_err(|e| e.to_string())?;

    if !canonical_plugin.starts_with(&canonical_root) {
        return Err("plugin_dir outside plugins root".to_string());
    }

    crate::plugin::signature::verify_plugin(&canonical_plugin)?;

    let token = {
        let bytes: [u8; 32] = rand::random();
        hex::encode(bytes)
    };
    let (tx, rx) = oneshot::channel();

    {
        let mut pending = manager.pending_spawns.lock().unwrap();
        pending.insert(token.clone(), PendingSpawn { tx });
    }

    let (mut rx_events, child) = app
        .shell()
        .sidecar("plugin-runner")
        .map_err(|e| e.to_string())?
        .args([
            "--plugin", &plugin_dir,
            "--host", &format!("127.0.0.1:{}", manager.listener_port),
            "--token", &token,
        ])
        .spawn()
        .map_err(|e| e.to_string())?;

    // Drena stdout/stderr del sidecar para que no se bloquee el pipe
    tokio::spawn(async move {
        use tauri_plugin_shell::process::CommandEvent;
        let mut window_start = std::time::Instant::now();
        let mut line_count = 0u64;
        let mut suppressed = 0u64;

        while let Some(ev) = rx_events.recv().await {
            match ev {
                CommandEvent::Stdout(line) | CommandEvent::Stderr(line) => {
                    if window_start.elapsed() > Duration::from_secs(1) {
                        if suppressed > 0 {
                            eprintln!("[sidecar] ({} lines suppressed)", suppressed);
                        }
                        window_start = std::time::Instant::now();
                        line_count = 0;
                        suppressed = 0;
                    }

                    if line_count >= MAX_LINES_PER_SEC {
                        suppressed += 1;
                        continue;
                    }
                    line_count += 1;

                    let text = String::from_utf8_lossy(&line);
                    let truncated = if text.len() > MAX_LINE_LEN {
                        format!("{}... [truncated, original {} bytes]", &text[..MAX_LINE_LEN], text.len())
                    } else {
                        text.to_string()
                    };
                    println!("[sidecar] {}", truncated);
                }
                CommandEvent::Terminated(payload) => {
                    eprintln!("[sidecar] terminated: {:?}", payload);
                    break;
                }
                _ => {}
            }
        }
    });

    // Espera el hello con timeout
    let (manifest, write_half, read_half) = tokio::time::timeout(Duration::from_secs(15), rx)
        .await
        .map_err(|_| "timeout waiting for hello".to_string())?
        .map_err(|_| "hello channel closed".to_string())?;

    if manifest.id != plugin_id {
        let _ = child.kill();
        return Err(format!("manifest.id mismatch: expected {plugin_id}, got {}", manifest.id));
    }

    let sidecar = Arc::new(ActiveSidecar {
        node_id: node_id.clone(),
        plugin_id,
        manifest: manifest.clone(),
        child: std::sync::Mutex::new(Some(child)),
        writer: tokio::sync::Mutex::new(write_half),
        pending_frames: std::sync::Mutex::new(std::collections::HashMap::new()),
        next_req_id: std::sync::atomic::AtomicU32::new(1),
        last_seen: std::sync::Mutex::new(std::time::Instant::now()),
        exited: std::sync::atomic::AtomicBool::new(false),
    });

    // Lanza el read_loop que consume read_half
    let app_clone = app.clone();
    let sidecar_clone = sidecar.clone();
    tokio::spawn(async move {
        read_loop(app_clone, sidecar_clone, read_half).await;
    });

    super::manager::spawn_watchdog(sidecar.clone());

    // Envía init (props vacío por ahora; los props se inyectan vía propertyChange)
    let init = serde_json::to_value(&HostToPlugin::Init {
        props,
        permissions: manifest.permissions.clone(),
    }).unwrap();
    {
        let mut writer = sidecar.writer.lock().await;
        write_json(&mut *writer, &init).await.map_err(|e| e.to_string())?;
    }

    manager.active.lock().unwrap().insert(node_id, sidecar);
    Ok(manifest)
}

#[tauri::command]
pub async fn plugin_destroy(
    manager: State<'_, Arc<SidecarManager>>,
    node_id: String,
) -> Result<bool, String> {
    let sidecar = manager.active.lock().unwrap().remove(&node_id);
    let Some(sidecar) = sidecar else { return Ok(true); };

    // Envía destroy gracefully
    let destroy_msg = serde_json::json!({"type": "destroy"});
    {
        let mut writer = sidecar.writer.lock().await;
        let _ = write_json(&mut *writer, &destroy_msg).await;
    }

    // Espera hasta 500ms a que el runner salga solo (polling del flag exited)
    let deadline = tokio::time::Instant::now() + Duration::from_millis(500);
    while tokio::time::Instant::now() < deadline {
        if sidecar.exited.load(std::sync::atomic::Ordering::SeqCst) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }

    // Si no salió solo (plugin colgado), matar
    if !sidecar.exited.load(std::sync::atomic::Ordering::SeqCst) {
        if let Some(child) = sidecar.child.lock().unwrap().take() {
            let _ = child.kill();
        }
    }
    Ok(true)
}

#[tauri::command]
pub async fn plugin_property_change(
    manager: State<'_, Arc<SidecarManager>>,
    node_id: String,
    name: String,
    value: serde_json::Value,
) -> Result<bool, String> {
    let sidecar = manager.active.lock().unwrap().get(&node_id).cloned();
    let Some(sidecar) = sidecar else { return Err("no active sidecar".into()) };

    let msg = serde_json::to_value(&HostToPlugin::PropertyChange { name, value })
        .unwrap();
    let mut writer = sidecar.writer.lock().await;
    write_json(&mut *writer, &msg).await.map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn plugin_event(
    manager: State<'_, Arc<SidecarManager>>,
    node_id: String,
    event: String,
    x: f64,
    y: f64,
) -> Result<bool, String> {
    let sidecar = manager.active.lock().unwrap().get(&node_id).cloned();
    let Some(sidecar) = sidecar else { return Err("no active sidecar".into()) };

    let msg = serde_json::to_value(&HostToPlugin::Event { event, x, y }).unwrap();
    let mut writer = sidecar.writer.lock().await;
    write_json(&mut *writer, &msg).await.map_err(|e| e.to_string())?;
    Ok(true)
}

const MAX_FRAME_DIM: u32 = 4096;
const MAX_FRAME_PIXELS: u64 = (MAX_FRAME_DIM as u64) * (MAX_FRAME_DIM as u64);

#[tauri::command]
pub async fn plugin_render_frame(
    manager: State<'_, Arc<SidecarManager>>,
    node_id: String,
    width: u32,
    height: u32,
) -> Result<serde_json::Value, String> {

    if width == 0 || height == 0 || width > MAX_FRAME_DIM || height > MAX_FRAME_DIM {
        return Err(format!("frame dims out of range: {width}x{height}"));
    }
    if (width as u64) * (height as u64) > MAX_FRAME_PIXELS {
        return Err(format!("frame too large: {width}x{height}"));
    }

    let sidecar = manager.active.lock().unwrap().get(&node_id).cloned();
    let Some(sidecar) = sidecar else { return Err("no active sidecar".into()) };

    let req_id = sidecar.next_req_id();
    let (tx, rx) = oneshot::channel();
    sidecar.pending_frames.lock().unwrap().insert(req_id, tx);

    let msg = serde_json::to_value(&HostToPlugin::RenderFrame { req_id, width, height })
        .unwrap();
    {
        let mut writer = sidecar.writer.lock().await;
        write_json(&mut *writer, &msg).await.map_err(|e| e.to_string())?;
    }

    let frame = tokio::time::timeout(Duration::from_secs(10), rx)
        .await
        .map_err(|_| "renderFrame timeout".to_string())?
        .map_err(|_| "renderFrame channel closed".to_string())?;

    let mut out = Vec::with_capacity(9 + frame.data.len());
    out.push(frame.format);
    out.extend_from_slice(&frame.width.to_be_bytes());
    out.extend_from_slice(&frame.height.to_be_bytes());
    out.extend_from_slice(&frame.data);

    let encoded = base64::engine::general_purpose::STANDARD.encode(&out);
    Ok(serde_json::json!({ "data": encoded }))
}

async fn read_loop(
    app: tauri::AppHandle,
    sidecar: Arc<ActiveSidecar>,
    mut read_half: tokio::net::tcp::OwnedReadHalf,
) {
    loop {
        match read_message(&mut read_half).await {
            Ok(Incoming::Json(v)) => {
                let parsed = match serde_json::from_value::<PluginToHost>(v.clone()) {
                    Ok(p) => p,
                    Err(e) => {
                        eprintln!("[host] failed to parse plugin message: {e}, raw: {v}");
                        continue;
                    }
                };
                match parsed {
                    PluginToHost::Ready => {
                        *sidecar.last_seen.lock().unwrap() = std::time::Instant::now();
                        let _ = app.emit("plugin:ready", serde_json::json!({"nodeId": sidecar.node_id}));
                    }
                    PluginToHost::RpcCall { req_id, method, args } => {
                        let app2 = app.clone();
                        let sc2 = sidecar.clone();
                        tokio::spawn(async move {
                            super::dispatch::handle_rpc(app2, sc2, req_id, method, args).await;
                        });
                    }
                    PluginToHost::Log { level, message } => {
                        println!("[plugin:{}] {} {}", sidecar.plugin_id, level, message);
                    }
                    PluginToHost::Error { message, stack } => {
                        eprintln!("[plugin:{}] ERROR: {} {:?}", sidecar.plugin_id, message, stack);
                    }
                    PluginToHost::Hello { .. } => {}
                }
            }
            Ok(Incoming::Frame(f)) => {
                *sidecar.last_seen.lock().unwrap() = std::time::Instant::now();
                if let Some(tx) = sidecar.pending_frames.lock().unwrap().remove(&f.req_id) {
                    let _ = tx.send(f);
                }
            }
            Ok(Incoming::Ping(ts)) => {
                *sidecar.last_seen.lock().unwrap() = std::time::Instant::now();
                let mut writer = sidecar.writer.lock().await;
                let _ = write_pong(&mut *writer, ts).await;
            }
            Ok(Incoming::Pong(_)) => {
                *sidecar.last_seen.lock().unwrap() = std::time::Instant::now();
            }
            Err(e) => {
                eprintln!("[host] read_loop ended for {}: {e}", sidecar.node_id);
                sidecar.exited.store(true, std::sync::atomic::Ordering::SeqCst);
                return;
            }
        }
    }
}

#[tauri::command]
pub async fn plugin_read_manifest(plugin_dir: String) -> Result<PluginManifest, String> {
    let path = std::path::PathBuf::from(&plugin_dir).join("manifest.json");
    let text = std::fs::read_to_string(&path)
        .map_err(|e| format!("cannot read {path:?}: {e}"))?;
    let manifest: PluginManifest = serde_json::from_str(&text)
        .map_err(|e| format!("cannot parse manifest: {e}"))?;
    Ok(manifest)
}