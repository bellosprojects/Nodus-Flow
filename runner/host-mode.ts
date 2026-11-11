import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { FramedConnection } from "./ipc.ts";
import type { PluginContext, PluginFactory, PluginInstance } from "./plugin-api.ts";
import type { HostToPlugin, PluginManifest, RpcMethod } from "./protocol.ts";
import { API_VERSION, PROTOCOL_VERSION } from "./protocol.ts";

export interface HoseModeOptions {
    pluginDir: string;
    host: string; // "127.0.0.1:PORT"
    token: string;
}

async function loadPlugin(pluginDir: string): Promise<{manifest: PluginManifest; factory: PluginFactory}> {
    const dir = await Deno.realPath(pluginDir);
    const manifest = JSON.parse(await Deno.readTextFile(resolve(dir, "manifest.json"))) as PluginManifest;
    if (manifest.apiVersion !== API_VERSION) {
        throw new Error(`apiVersion mismatch: plugin=${manifest.apiVersion}, runner=${API_VERSION}`);
    }
    const entry = await Deno.realPath(resolve(dir, manifest.entryPoint));
    if(!entry.startsWith(dir + sep)) throw new Error(`Entry escapes plugin dir`);
    const mod = await import(pathToFileURL(entry).href);
    if (typeof mod.default !== "function") throw new Error(`Entry must export default a factory`);
    return {manifest: manifest, factory: mod.default as PluginFactory };
}

export async function runHostMode(opts:HoseModeOptions): Promise<void> {
    
    delete (globalThis as any).localStorage;
    delete (globalThis as any).sessionStorage;
    delete (globalThis as any).indexedDB;
    delete (globalThis as any).caches;
    
    const {manifest, factory } = await loadPlugin(opts.pluginDir);
    console.log(`[runner] loaded ${manifest.id} v${manifest.version}`);

    try {
        await Deno.permissions.revoke({ name: "read" });
        const status = await Deno.permissions.query({ name: "read" });
        console.log(`[runner] fs read locked: ${status.state}`);
    } catch (e) {
        console.warn(`[runner] could not revoke read:`, e);
    }

    try {
        await Deno.permissions.revoke({ name: "write" });
    } catch { /* no write granting de todos modos */ }

    const [ hostname, portStr ] = opts.host.split(":");
    const conn = await Deno.connect({ hostname, port: parseInt(portStr, 10 )});
    
    try {
        await Deno.permissions.revoke({ name: "net" });
        const status = await Deno.permissions.query({ name: "net" });
        console.log(`[runner] net locked: ${status.state}`);
    } catch (e) {
        console.warn(`[runner] could not revoke net:`, e);
    }

    Deno.connect = function() {
        throw new Error("El acceso a Deno.connect() ha sido bloqueado explícitamente.");
    };

    const denoRef = (globalThis as any).Deno;
    delete (globalThis as any).Deno;
    
    const ipc = new FramedConnection(conn);

    await ipc.sendJson({
        type: "hello", token: opts.token,
        protocolVersion: PROTOCOL_VERSION, manifest
    });

    let instance: PluginInstance | null = null;
    let nextRpcId = 1;
    const pendingRpc = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void}>();

    const callRpc = (method: RpcMethod, args: unknown[]): Promise<unknown> => {
        const id = nextRpcId++;
        return new Promise((resolve, reject) => {
            pendingRpc.set(id, { resolve, reject });
            ipc.sendJson({ type: "rpcCall", reqId: id, method, args }).catch(reject);
        });
    };

    const buildContext = (permissions: string[]): PluginContext => ({
        nodeApi: permissions.includes("node") ? {
            updateTitle: (t) => { callRpc("nodeApi.updateTitle", [t]).catch(e => console.error(`[runner] rpc: ${e}`)); },
            updateProperty: (k, v) => { callRpc("nodeApi.updateProperty", [k, v]).catch(e => console.error(`[runner] rpc: ${e}`)); },
            resize: (w, h) => { callRpc("nodeApi.resize", [w, h]).catch(e => console.error(`[runner] rpc: ${e}`)); },
            invalidateRender: () => { callRpc("nodeApi.invalidateRender", []).catch(e => console.error(`[runner] rpc: ${e}`)); },
        } : undefined,

        network: permissions.includes("network") ? {
            fetch: async (input, init) => {
                const url = typeof input === "string" ? input
                    : input instanceof URL ? input.href : input.url;

                const r = await callRpc("network.fetch", [url, init]) as {
                    status: number; headers: Record<string, string>; body: string;
                };

                const bin = Uint8Array.from(atob(r.body), c => c.charCodeAt(0));

                return new Response(bin, { status: r.status, headers: r.headers });
            }
        } : undefined
    });

    try {
        for await (const msg of ipc.messages()) {
            if (msg.kind === "ping") { await ipc.sendPong(msg.payload); continue; }

            if (msg.kind !== "json") continue;

            const m = msg.payload as HostToPlugin;

            switch(m.type) {
                case "init": {
                    instance = factory();
                    const ctx = buildContext(m.permissions);
                    if (instance.onLoad) instance.onLoad(m.props, ctx);
                    await ipc.sendJson({ type: "ready", manifest });
                    break;
                }

                case "propertyChange": {
                    instance?.listeners?.onPropertyChanges?.(m.name, m.value);
                    break;
                }

                case "event": {
                    const fn = instance?.listeners?.[
                        m.event === "click" ? "onClick"
                        : m.event === "mousemove" ? "onMouseMove"
                        : m.event === "dblclick" ? "onDoubleClick"
                        : m.event === "rightclick" ? "onRightClick"
                        : "onMouseUp"
                    ];
                    fn?.(m.x, m.y);
                    break;
                }

                case "renderFrame": {
                    const render = instance?.render.renderCanvas;
                    if (!render) {
                        await ipc.sendFrame({ reqId: m.reqId, width: 0, height: 0, format: 0, data: new Uint8Array(0) });
                        break;
                    }
                    const result = render(m.width, m.height);

                    if (!result) {
                        await ipc.sendFrame({ reqId: m.reqId, width: 0, height: 0, format: 0, data: new Uint8Array(0) });
                        break;
                    }

                    if ("encoded" in result) {
                        await ipc.sendFrame({
                            reqId: m.reqId,
                            width: result.width,
                            height: result.height,
                            format: 1,
                            data: result.encoded,
                        });
                        break;
                    }

                    const raw = result.data;
                    const bytes: Uint8Array = raw instanceof Uint8Array
                        ? raw
                        : new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);

                    const expected = m.width * m.height * 4;
                    if (bytes.byteLength !== expected) {
                        await ipc.sendFrame({ reqId: m.reqId, width: 0, height: 0, format: 0, data: new Uint8Array(0) });
                        break;
                    }

                    await ipc.sendFrame({
                        reqId: m.reqId, width: m.width, height: m.height, format: 0, data: bytes,
                    });
                    break;
                }

                case "rpcResponse": {
                    const  p = pendingRpc.get(m.reqId);
                    if (!p) break;
                    pendingRpc.delete(m.reqId);
                    m.ok ? p.resolve(m.data) : p.reject(new Error(m.error));
                    break;
                }

                case "destroy": {
                    if(instance?.onDestroy) instance.onDestroy();
                    break;
                }
            }
        } 
    } finally {
        ipc.close();
    }
}