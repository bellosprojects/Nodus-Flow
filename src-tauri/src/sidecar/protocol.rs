use serde::{Deserialize, Serialize};

pub const PROTOCOL_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub api_version: String,
    pub entry_point: String,
    pub nodus_version: String,
    pub publisher: String,
    pub description: String,
    pub usage_properties: std::collections::HashMap<String, String>,
    pub tags: Vec<String>,
    pub permissions: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub allowed_hosts: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum PluginToHost {
    Hello {
        token: String,
        protocol_version: u32,
        manifest: PluginManifest,
    },
    Ready,
    RpcCall {
        req_id: u32,
        method: String,
        args: serde_json::Value,
    },
    Log {
        level: String,
        message: String,
    },
    Error {
        message: String,
        stack: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum HostToPlugin {
    Init {
        props: serde_json::Value,
        permissions: Vec<String>,
    },
    PropertyChange {
        name: String,
        value: serde_json::Value,
    },
    Event {
        event: String,
        x: f64,
        y: f64,
    },
    RenderFrame {
        req_id: u32,
        width: u32,
        height: u32,
    },
    RpcResponse {
        req_id: u32,
        ok: bool,
        data: Option<serde_json::Value>,
        error: Option<String>,
    },
    Destroy,
}