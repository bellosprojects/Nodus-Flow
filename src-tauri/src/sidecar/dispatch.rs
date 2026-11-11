use std::sync::Arc;
use base64::Engine;
use tauri::Emitter;

use super::manager::ActiveSidecar;
use super::framing::write_json;

pub async fn handle_rpc(
    app: tauri::AppHandle,
    sidecar: Arc<ActiveSidecar>,
    req_id: u32,
    method: String,
    args: serde_json::Value,
) {
    let result: Result<serde_json::Value, String> = match method.as_str() {
        "network.fetch" => do_network_fetch(&sidecar, args).await,
        "nodeApi.updateTitle" => do_node_op(&app, &sidecar, "updateTitle", args),
        "nodeApi.updateProperty" => do_node_op(&app, &sidecar, "updateProperty", args),
        "nodeApi.resize" => do_node_op(&app, &sidecar, "resize", args),
        "nodeApi.invalidateRender" => do_node_op(&app, &sidecar, "invalidateRender", args),
        "assets.load" => Err("assets.load not implemented".into()),
        other => Err(format!("unknown rpc: {other}")),
    };

    let response = match result {
        Ok(data) => serde_json::json!({
            "type": "rpcResponse", "reqId": req_id, "ok": true, "data": data
        }),
        Err(err) => serde_json::json!({
            "type": "rpcResponse", "reqId": req_id, "ok": false, "error": err
        }),
    };

    let mut writer = sidecar.writer.lock().await;
    if let Err(e) = write_json(&mut *writer, &response).await {
        eprintln!("[host] failed to send rpcResponse: {e}");
    }
}

fn do_node_op(
    app: &tauri::AppHandle,
    sidecar: &ActiveSidecar,
    method: &str,
    args: serde_json::Value,
) -> Result<serde_json::Value, String> {
    if !sidecar.manifest.permissions.iter().any(|p| p == "node") {
        return Err("permission denied: node".into());
    }

    // Para updateProperty validamos que la clave esté declarada
    if method == "updateProperty" {
        let key = args.get(0).and_then(|v| v.as_str()).ok_or("missing key")?;
        if !sidecar.manifest.usage_properties.contains_key(key) {
            return Err(format!("property not declared: {key}"));
        }
    }

    // Fire-and-forget al frontend (no esperamos respuesta)
    app.emit(
        "plugin:node_api",
        serde_json::json!({
            "nodeId": sidecar.node_id,
            "method": method,
            "args": args,
        }),
    ).map_err(|e| e.to_string())?;

    Ok(serde_json::Value::Null)
}

async fn do_network_fetch(
    sidecar: &ActiveSidecar,
    args: serde_json::Value,
) -> Result<serde_json::Value, String> {
    if !sidecar.manifest.permissions.iter().any(|p| p == "network") {
        return Err("permission denied: network".into());
    }

    let url_str = args.get(0).and_then(|v| v.as_str()).ok_or("missing url")?;
    if !url_str.starts_with("https://") && !url_str.starts_with("http://") {
        return Err(format!("protocol not allowed: {url_str}"));
    }

    let parsed = reqwest::Url::parse(url_str).map_err(|e| format!("Invalid url: {e}"))?;
    let host = parsed.host_str().ok_or("missing host")?;

    if !is_host_allowed(host, sidecar.manifest.allowed_hosts.as_deref()) {
        return Err(format!("host not allowed: {host}"));
    }

    let init = args.get(1).cloned().unwrap_or(serde_json::Value::Null);
    let method = init.get("method").and_then(|v| v.as_str()).unwrap_or("GET");
    let body = init.get("body").and_then(|v| v.as_str()).unwrap_or("");

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client.request(method.parse().map_err(|e| format!("bad method: {e}"))?, url_str);

    if let Some(headers) = init.get("headers").and_then(|v| v.as_object()) {
        for (k, v) in headers {
            if let Some(vs) = v.as_str() {
                req = req.header(k, vs);
            }
        }
    }
    if !body.is_empty() {
        req = req.body(body.to_string());
    }

    let res = req.send().await.map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let headers: std::collections::HashMap<String, String> = res
        .headers()
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or("").to_string()))
        .collect();
    let bytes = res.bytes().await.map_err(|e| e.to_string())?;
    let body_b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);

    Ok(serde_json::json!({
        "status": status,
        "headers": headers,
        "body": body_b64,
    }))
}

fn is_host_allowed(host: &str, allowed: Option<&[String]>) -> bool {
    let Some(list) = allowed else { return false; };
    for pattern in list {
        if pattern == "*" { return true; }
        if let Some(suffix) = pattern.strip_prefix("*.") {
            if host.eq_ignore_ascii_case(suffix) || host.to_ascii_lowercase().ends_with(&format!(".{}", suffix.to_ascii_lowercase())) {
                return true;
            }
        } else if pattern.eq_ignore_ascii_case(host) {
            return true;
        }
    }
    false
}