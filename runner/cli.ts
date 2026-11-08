import { resolve, sep} from "node:path";
import { pathToFileURL } from "node:url";
import { API_VERSION, type PluginManifest } from "./protocol.ts";
import type { PluginContext, PluginFactory, PluginInstance } from "./plugin-api.ts";

export interface CliOptions {
    pluginDir: string;
    testPropsFile?: string;
    testProps?: string;
    testMs: number;
}

interface Loaded {
    manifest: PluginManifest;
    factory: PluginFactory;
    moduleUrl: string;
}

async function loadPlugin(pluginDir: string): Promise<Loaded> {
    const canonicalDir = await Deno.realPath(pluginDir);

    const manifestPath = resolve(canonicalDir, "manifest.json");
    let manifestText: string;

    try {
        manifestText = await Deno.readTextFile(manifestPath);
    } catch {
        throw new Error(`Cannot read manifest at ${manifestPath}`);
    }

    let manifest: PluginManifest;

    try {
        manifest = JSON.parse(manifestText) as PluginManifest;
    } catch (e) {
        throw new Error(`Invalid manifest JSON: ${e}`);
    }

    for (const field of ['id', 'name', 'version', 'apiVersion', 'entryPoint'] as const) {
        if(!manifest[field]) {
            throw new Error(`Manifest missing required filed: ${field}`);
        }
    }

    if (manifest.apiVersion !== API_VERSION) {
        throw new Error(
            `Plugin requires version "${manifest.apiVersion}", runner provides "${API_VERSION}"`,
        );
    }

    const entryPath = resolve(canonicalDir, manifest.entryPoint);
    const canonicalEntry = await Deno.realPath(entryPath);
    if (!canonicalEntry.startsWith(canonicalDir + sep)) {
        throw new Error(`Entry point escapes plugin directory: ${manifest.entryPoint}`);
    }

    const moduleUrl = pathToFileURL(canonicalEntry).href;
    const mod = await import(moduleUrl);

    if(typeof mod.default !== "function") {
        throw new Error(`Plugin entry point must 'export default' a factory function`);
    }

    return { manifest, factory: mod.default as PluginFactory, moduleUrl };
}

function buildMockContext(manifest: PluginManifest): PluginContext {
    const canNode = manifest.permissions.includes("node");
    const canNetwork = manifest.permissions.includes("network");
    const canChannels = manifest.permissions.includes("channels");

    return {
        nodeApi: canNode
            ? {
                updateTitle: (t) => console.log(`    [node] updateTitle(${JSON.stringify(t)})`),
                updateProperty: (k, v) => console.log(`    [node] updateProperty(${JSON.stringify(k)}, ${JSON.stringify(v)})`),
                resize: (w, h) => console.log(`    [node] resize(${w}, ${h})`),
                invalidateRender: () => console.log(`    [node] invalidateRender()`)
            }
            : undefined,

        network: canNetwork
            ? {
                fetch: (input, init) => {
                    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
                    console.log(`    [net] fetch(${url})`);
                    return fetch(input, init);
                }
            } : undefined,

        channels: canChannels
            ? {
                writeChannel: (id, v) => console.log(`    [channels] writeChannel(${JSON.stringify(id)},${JSON.stringify(v)})`),
                readChannel: (id) => console.log(`    [channles] readChannel(${JSON.stringify(id)})`)
            } : undefined,
    }
}

export async function runCli(opts:CliOptions): Promise<void> {
    console.log(`[runner] CLI mode`);
    console.log(`[runner] Plugin dir: ${opts.pluginDir}`);

    const { manifest, factory, moduleUrl} = await loadPlugin(opts.pluginDir);

    console.log(`[runner] Loaded: ${manifest.name} v${manifest.version} (${manifest.id})`);
    console.log(`[runner] Entry: ${moduleUrl}`);
    console.log(`[runner] Perms: ${manifest.permissions.join(", ") || "(none"}`);

    let props: Record<string, unknown> = {};
    if (opts.testPropsFile) {
        let raw: string;
        try {
            raw = await Deno.readTextFile(opts.testPropsFile);
        } catch (e) {
            throw new Error(`Cannot read props file "${opts.testPropsFile}": ${e}`);
        }

        try {
            props = JSON.parse(raw) as Record<string, unknown>;
        } catch (e) {
            throw new Error(
                `Invalid JSON in props file "${opts.testPropsFile}": ${e}\n` +
                `File contents: ${raw.slice(0, 200)}`,
            );
        }
    } else if (opts.testProps) {
        try {
            props = JSON.parse(opts.testProps) as Record<string, unknown>;
        } catch (e) {
            throw new Error(
                `Invalid --test-props JSON: ${e}\n` +
                `Received: ${JSON.stringify(opts.testProps)}\n` +
                `Tip: in PowerShell use --test-props-file or the --% symbol.`,
            );
        }
    }

    const filtered: Record<string, unknown> = {};
    for (const key of Object.keys(manifest.usageProperties ?? {})) {
        if (key in props) filtered[key] = props[key];
    }

    const context = buildMockContext(manifest);
    const instance: PluginInstance = factory();

    console.log(`[runner] onLoad...`);
    if (typeof instance.onLoad === "function") {
        instance.onLoad(filtered, context);
    }

    console.log(`[runner] Running for ${opts.testMs}ms...`);
    await new Promise((r) => setTimeout(r, opts.testMs));

    console.log(`[runner] onDestroy...`);
    if (typeof instance.onDestroy === "function") {
        try {
            instance.onDestroy();
        } catch (e) {
            console.error(`    [destroy] threw: ${e}`);
        }
    }

    console.log(`[runner] Done.`);
}