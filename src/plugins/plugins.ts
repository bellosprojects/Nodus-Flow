import { listen } from "@tauri-apps/api/event";
import { CanvasKit, type Image as CanvasKitImage } from "canvaskit-wasm";
import { createSignal } from "solid-js";
import { addNodeProperty, finalizeNodeSize, getNode, Node, updateNodeSize } from "../models/nodes";
import { actionUpdateNodeTitle } from "../core/actions";
import { invoke } from "@tauri-apps/api/core";

// Por ahora solo se usan
// node: editar propiedades del nodo
// network: hacer peticiones https/http
export type Permission = "node" | "network" | "assets" | "channels";

export type ViewFieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select';
export type ViewPreviewKind = 'image' | 'url' | 'none';

export interface ViewField {
    key: string;
    label: string;
    type: ViewFieldType;
    placeholder?: string;
    preview?: ViewPreviewKind;
    options?: Array<{value: string; label: string}>;
    min?: number;
    max?: number;
}

export interface PluginsViewSpec {
    type: 'form';
    fields: ViewField[];
}

export interface PluginManifest {
    id: string;
    name: string;
    version: string;
    apiVersion: string;
    entryPoint: string;
    nodusVersion: string;
    publisher: string;
    description: string;
    // Las propiedades van de la forma
    // propertyName: descripcion (que hace con la propiedad o para que la usa)
    usageProperties: Record<string, string>;
    tags: string[];
    permissions: Permission[];
    allowedHosts?: string[];
    view?: PluginsViewSpec;
}

export interface InstalledPlugin {
    manifest: PluginManifest;
    dir: string;
}

export interface PluginView {
    renderView(container: HTMLElement): void;
    onViewClose?(): void;
    getState?(): Record<string, any>;
}

interface RegisteredPlugin {
    manifest: PluginManifest;
    dir: string;
}

interface ActiveHandle {
    nodeId: string;
    pluginId: string;
    manifest: PluginManifest;
}

interface CachedFrame {
    image: CanvasKitImage;
    width: number;
    height: number;
}

const MAX_FRAME_BYTES = 16 * 1024 * 1024;

class PluginManager {
    private ck?: CanvasKit;
    private registered = new Map<string, RegisteredPlugin>();
    private active = new Map<string, ActiveHandle>();
    private frameCache = new Map<string, CachedFrame>();
    private dirty = new Set<string>();
    private pendingFrames = new Set<string>();
    private pendingsSpawns = new Set<string>();
    private frameReadyCallbacks: Array<() => void> = [];

    private versionSignal = createSignal(0);
    getVersion() { return this.versionSignal[0](); }
    private bumpVersion() { this.versionSignal[1](v => v + 1); }

    constructor() {

        listen<{nodeId: string, method: string, args: any[] }>('plugin:node_api', (event) => {
            const { nodeId, method, args } = event.payload;
            try {
                switch (method) {
                    case 'updateTitle': {
                        const current = getNode(nodeId);
                        if (current) actionUpdateNodeTitle(nodeId, current.title || '', args[0]);
                        break;
                    }

                    case 'updateProperty':
                        addNodeProperty(nodeId, args[0], args[1]);
                        this.dirty.add(nodeId);
                        this.bumpVersion();
                        break;
                    case 'resize':
                        updateNodeSize(nodeId, args[0], args[1]);
                        finalizeNodeSize(nodeId);
                        break;

                    case 'invalidateRender':
                        console.log(`[plugin] invalidateRender for ${nodeId}`);
                        this.dirty.add(nodeId);
                        if (!this.pendingFrames.has(nodeId)) {
                            const frame = this.frameCache.get(nodeId);
                            if (frame) {
                                this.dirty.delete(nodeId);
                                void this.requestFrame(nodeId, frame.width, frame.height);
                            }
                        }
                        break;
                }
            } catch (e) {
                console.error(`[plugin] node_api ${method} failed for ${nodeId}:`, e);
            }
        }).catch(e => console.error('[plugin] failed to listen to node_api:', e));
    }

    registerPluginManifest(manifest: PluginManifest, dir: string): void {
        this.registered.set(manifest.id, { manifest, dir });
        this.bumpVersion();
    }

    async initNodePlugin(
        nodeId: string,
        pluginId: string,
        node: Node,
        baseContext: {ck?: CanvasKit}
    ) : Promise<void> {
        if(baseContext.ck && !this.ck) this.ck = baseContext.ck;

        const entry = this.registered.get(pluginId);
        if(!entry) {
            console.warn(`[plugin] not registered: ${pluginId}`);
            return;
        }

        if(this.active.has(nodeId)) {
            await this.destroyNodePlugin(nodeId);
        }

        if(this.pendingsSpawns.has(nodeId)) return;
        this.pendingsSpawns.add(nodeId);
        let nextPlugin: { pluginId: string; node: Node } | undefined;

        try {

            const props: Record<string, unknown> = {};
            for (const key of Object.keys(entry.manifest.usageProperties)) {
                if (key in node.properties) props[key] = node.properties[key];
            }

            const manifest = await invoke<PluginManifest>('plugin_spawn', {
                nodeId, pluginId, pluginDir: entry.dir, props
            });
            const currentNode = getNode(nodeId);
            if (!currentNode || currentNode.properties.pluginId !== pluginId) {
                await invoke('plugin_destroy', { nodeId });
                const currentPluginId = currentNode?.properties.pluginId;
                if (currentNode && typeof currentPluginId === "string" && currentPluginId) {
                    nextPlugin = { pluginId: currentPluginId, node: currentNode };
                }
            } else {
                this.active.set(nodeId, { nodeId, pluginId, manifest });
                this.dirty.add(nodeId);
                this.bumpVersion();
                console.log(`Instaced: ${nodeId} to ${pluginId}`);
            }

        } catch (err) {
            console.error(`[plugin] spawn failed for ${nodeId}:`, err);
        } finally {
            this.pendingsSpawns.delete(nodeId);
        }

        if (nextPlugin) {
            await this.initNodePlugin(nodeId, nextPlugin.pluginId, nextPlugin.node, baseContext);
        }
    }

    getNodeRenderFrame(nodeId: string, width: number, height: number): CanvasKitImage | null {
        if (!this.active.has(nodeId)) return null;

        const w = Math.max(1, Math.round(width));
        const h = Math.max(1, Math.round(height));

        const cached = this.frameCache.get(nodeId);
        const isDirty = this.dirty.has(nodeId);
        const sizeMatches = cached && cached.width === w && cached.height === h;

        if (sizeMatches && !isDirty) return cached.image;

        if (!this.pendingFrames.has(nodeId)) {
            this.dirty.delete(nodeId);
            void this.requestFrame(nodeId, w, h);
        }

        return cached?.image ?? null;
    }

    private async requestFrame(nodeId: string, width: number, height: number): Promise<void> {
        if (!this.ck) return;
        this.pendingFrames.add(nodeId);
        try {
            const result = await invoke<{ data: string }>('plugin_render_frame', { nodeId, width, height });
            const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));

            if (bytes.byteLength < 9) return;

            const format = bytes[0];
            const fw = new DataView(bytes.buffer).getUint32(1, false);
            const fh = new DataView(bytes.buffer).getUint32(5, false);
            if (fw === 0 || fh === 0) return;

            const payload = bytes.subarray(9);

            if(format === 0 && payload.byteLength > MAX_FRAME_BYTES) {
                console.error(`[plugin] frame too large for ${nodeId}: ${payload.byteLength} bytes`);
                return;
            }

            if (format === 1 && payload.byteLength > MAX_FRAME_BYTES) {
                console.error(`[plugin] encoded frame too large for ${nodeId}: ${payload.byteLength} bytes`);
                return;
            }

            let image: CanvasKitImage | null = null;
            if (format === 0) {
                // RGBA crudo
                image = this.ck.MakeImage(
                    { width: fw, height: fh, colorType: this.ck.ColorType.RGBA_8888, alphaType: this.ck.AlphaType.Unpremul, colorSpace: this.ck.ColorSpace.SRGB },
                    payload,
                    fw * 4,
                );
            } else {
                // Encoded (PNG/JPEG)
                image = this.ck.MakeImageFromEncoded(payload);
            }

            if (!image) {
                console.error(`[plugin] decode failed for ${nodeId} (format=${format})`);
                return;
            }

            const old = this.frameCache.get(nodeId);
            this.frameCache.set(nodeId, { image, width: fw, height: fh });
            if (old) { try { old.image.delete(); } catch {} }
            this.fireFrameReady();
        } catch (err) {
            console.error(`[plugin] frame request failed for ${nodeId}:`, err);
        } finally {
            this.pendingFrames.delete(nodeId);
        }
    }

    onFrameReady(cb: () => void): () => void {
        this.frameReadyCallbacks.push(cb);
        return () => {
            const i = this.frameReadyCallbacks.indexOf(cb);
            if (i >= 0) this.frameReadyCallbacks.splice(i, 1);
        };
    }

    private fireFrameReady(): void {
        for (const cb of this.frameReadyCallbacks) {
            try { cb(); } catch (e) { console.error('[plugin] frame ready cb error:', e); }
        }
    }

    updateNodeProperties(nodeId: string, propertyName: string, propertyValue: any): void {
        const handle = this.active.get(nodeId);
        if (!handle) return;
        if (!(propertyName in handle.manifest.usageProperties)) return;

        invoke('plugin_property_change', {
            nodeId, name: propertyName, value: propertyValue,
        }).catch(e => console.error(`[plugin] property change failed:`, e));

        this.dirty.add(nodeId);
    }

    async destroyNodePlugin(nodeId: string): Promise<void> {
        const handle = this.active.get(nodeId);
        if (!handle) return;

        this.active.delete(nodeId);
        this.dirty.delete(nodeId);
        this.pendingFrames.delete(nodeId);
        this.pendingsSpawns.delete(nodeId);
        const cached = this.frameCache.get(nodeId);
        if (cached) {
            try { cached.image.delete(); } catch { /* */ }
            this.frameCache.delete(nodeId);
        }
        this.bumpVersion();

        try {
            await invoke('plugin_destroy', { nodeId });
        } catch (e) {
            console.error(`[plugin] destroy failed for ${nodeId}:`, e);
        }
    }

    hasActiveInstance(nodeId: string): boolean {
        return this.active.has(nodeId);
    }

    getActivePluginId(nodeId: string): string | undefined {
        return this.active.get(nodeId)?.pluginId;
    }

    getActiveInstancesIds(): string[] {
        return Array.from(this.active.keys());
    }

    getRegisteredPluginsManifest(): PluginManifest[] {
        return Array.from(this.registered.values()).map(e => e.manifest);
    }

    getActivePluginsView(): { view: PluginView; name: string; node: string }[] {
        const out: { view: PluginView; name: string; node: string }[] = [];
        for (const [nodeId, handle] of this.active) {
            out.push({
                view: this.makeView(nodeId, handle.manifest),
                name: handle.manifest.name,
                node: nodeId,
            });
        }
        return out;
    }

    private makeView(nodeId: string, manifest: PluginManifest): PluginView {
        return {
            renderView: (container: HTMLElement) => {
                container.innerHTML = '';

                const wrap = document.createElement('div');
                wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:4px;font-family:sans-serif;font-size:12px;color:#ddd;';

                const header = document.createElement('div');
                header.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:4px;';
                header.innerHTML = `
                    <div style="width:24px;height:24px;border-radius:6px;background:linear-gradient(135deg,rgba(154,196,209,0.35),rgba(154,196,209,0.1));border:1px solid rgba(154,196,209,0.25);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:12px;color:white;">${manifest.name.charAt(0).toUpperCase()}</div>
                    <div>
                        <div style="font-weight:500;color:white;font-size:13px;">${manifest.name}</div>
                        <div style="font-size:10px;color:#888;">Node: ${nodeId}</div>
                    </div>
                `;
                wrap.appendChild(header);

                if (!manifest.view || manifest.view.type !== 'form') {
                    const empty = document.createElement('p');
                    empty.style.cssText = 'color:#888;font-size:11px;margin:0;';
                    empty.textContent = 'This plugin does not expose configuration fields.';
                    wrap.appendChild(empty);
                    container.appendChild(wrap);
                    return;
                }

                const currentNode = getNode(nodeId);
                if (currentNode)
                for (const field of manifest.view.fields) {
                    wrap.appendChild(this.renderField(nodeId, field, currentNode));
                }

                container.appendChild(wrap);
            },
        };
    }

    private renderField(nodeId: string, field: ViewField, node: Node | null): HTMLElement {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-direction:column;gap:4px;';

        const label = document.createElement('label');
        label.textContent = field.label;
        label.style.cssText = 'font-size:11px;color:#aaa;font-weight:500;';
        row.appendChild(label);

        const currentValue = node?.properties?.[field.key];

        if (field.type === 'text' || field.type === 'textarea') {
            const input = field.type === 'textarea'
                ? document.createElement('textarea')
                : document.createElement('input');
            if (input instanceof HTMLInputElement) input.type = 'text';
            (input as HTMLInputElement | HTMLTextAreaElement).value = String(currentValue ?? '');
            (input as HTMLInputElement | HTMLTextAreaElement).placeholder = field.placeholder ?? '';
            input.style.cssText = 'width:100%;padding:6px 8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:4px;color:white;font-size:12px;font-family:inherit;outline:none;box-sizing:border-box;';
            if (field.type === 'textarea') (input as HTMLTextAreaElement).rows = 4;

            input.addEventListener('focus', () => { input.style.borderColor = 'rgba(154,196,209,0.5)'; });
            input.addEventListener('blur', () => { input.style.borderColor = 'rgba(255,255,255,0.08)'; });

            input.addEventListener('input', () => {
                addNodeProperty(nodeId, field.key, input.value);
            });

            row.appendChild(input);

            if (field.preview === 'image') {
                const img = document.createElement('img');
                img.style.cssText = 'width:100%;max-height:120px;object-fit:contain;border-radius:4px;margin-top:4px;background:rgba(0,0,0,0.2);border:1px solid rgba(255,255,255,0.04);';
                img.onerror = () => { img.style.display = 'none'; };
                img.onload = () => { img.style.display = 'block'; };
                const value = String(currentValue ?? '');
                if (value) { img.src = value; } else { img.style.display = 'none'; }
                input.addEventListener('input', () => {
                    const v = input.value.trim();
                    if (v) { img.src = v; img.style.display = 'block'; } else { img.style.display = 'none'; }
                });
                row.appendChild(img);
            }

        } else if (field.type === 'number') {
            const input = document.createElement('input');
            input.type = 'number';
            input.value = String(currentValue ?? 0);
            input.min = String(field.min ?? '');
            input.max = String(field.max ?? '');
            input.style.cssText = 'width:100%;padding:6px 8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:4px;color:white;font-size:12px;outline:none;box-sizing:border-box;';
            input.addEventListener('input', () => {
                const num = parseFloat(input.value);
                if (Number.isFinite(num)) addNodeProperty(nodeId, field.key, num);
            });
            row.appendChild(input);

        } else if (field.type === 'boolean') {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = Boolean(currentValue);
            input.addEventListener('change', () => {
                addNodeProperty(nodeId, field.key, input.checked);
            });
            row.appendChild(input);

        } else if (field.type === 'select') {
            const select = document.createElement('select');
            select.style.cssText = 'width:100%;padding:6px 8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:4px;color:white;font-size:12px;outline:none;box-sizing:border-box;';
            for (const opt of field.options ?? []) {
                const o = document.createElement('option');
                o.value = opt.value;
                o.textContent = opt.label;
                if (String(currentValue) === opt.value) o.selected = true;
                select.appendChild(o);
            }
            select.addEventListener('change', () => {
                addNodeProperty(nodeId, field.key, select.value);
            });
            row.appendChild(select);
        }

        return row;
    }

    async destroyAllInstances(): Promise<void> {
        const ids = Array.from(this.active.keys());
        if (ids.length === 0) return;
        await Promise.allSettled(ids.map(id => this.destroyNodePlugin(id)));
    }

    dispatchEvent(nodeId: string, event: string, x: number, y:number):void {
        if(!this.active.has(nodeId)) return;
        invoke('plugin_event', { nodeId, event, x, y }).catch(e => console.error(`[plugin] event ${event} failed for ${nodeId}:`, e));
    }
}

export const nodusPluginManager = new PluginManager();