export const PROTOCOL_VERSION = 1 as const;
export const API_VERSION = "1" as const;

export type Permission = "node" | "network" | "assets" | "channels";

export interface PluginManifest {
    id: string;
    name: string;
    version: string;
    apiVersion: string;
    entryPoint: string;
    nodusVersion: string;
    publisher: string;
    description: string;
    usageProperties: Record<string, string>;
    tags: string[];
    permissions: Permission[];
    allowedHosts?: string[];
}

export type MouseEventType = "click" | "mousemove" | "dblclick" | "rightclick" | "mouseup";

export type RpcMethod = 
    | "network.fetch"
    | "nodeApi.updateTitle"
    | "nodeApi.updateProperty"
    | "nodeApi.resize"
    | "nodeApi.invalidateRender"
    | "assets.load"
    | "channels.read"
    | "channels.write";

export type LogLevel = "debug" | "info" | "warn" | "error";

export type HostToPlugin =
    | { type: 'init'; pluginId: string; props: Record<string, unknown>; permissions: Permission[] }
    | { type: 'propertyChange'; name: string; value: unknown }
    | { type: 'event'; event: MouseEventType; x: number, y: number }
    | { type: 'renderFrame'; reqId: number; width: number; height: number}
    | { type: 'rpcResponse'; reqId: number; ok: true; data: unknown }
    | { type: 'rpcResponse'; reqId: number; ok: false; error: string }
    | { type: 'ping'; ts: number }
    | { type: 'destroy' };

export type PluginToHost = 
    | { type: 'hello'; token: string; protocolVersion: number; manifest: PluginManifest }
    | { type: 'ready'; manifest: PluginManifest }
    | { type: 'rpcCall'; reqId: number; method: RpcMethod; args: unknown[] }
    | { type: 'log'; level: LogLevel; message: string }
    | { type: 'error'; message: string; stack?: string }
    | { type: 'pong'; ts: number };

export const ALLOWED_PROTOCOLS = /^https?:\/\//i;