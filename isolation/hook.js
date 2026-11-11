window.__TAURI_ISOLATION_HOOK__ = (payload) => {
    // Payload inválido → dejar pasar sin tocar (cubre binarios y respuestas raras)
    if (payload === null || payload === undefined) return payload;
    if (typeof payload !== 'object' || Array.isArray(payload)) return payload;
    if (typeof payload.cmd !== 'string') return payload;

    const BLOCKED = { cmd: '__blocked_by_isolation__', options: {} };

    const PLUGIN_COMMANDS = new Set([
        'plugin_spawn',
        'plugin_destroy',
        'plugin_property_change',
        'plugin_event',
        'plugin_render_frame',
        'plugin_scan_installed',
    ]);

    // Solo bloqueamos comandos de plugin que no estén en la lista blanca
    if (payload.cmd.startsWith('plugin_') && !PLUGIN_COMMANDS.has(payload.cmd)) {
        console.error('[hook] BLOCKED unknown plugin cmd:', payload.cmd);
        return BLOCKED;
    }

    // Los argumentos del comando están en payload.payload, NO en payload.options
    const args = payload.payload || {};

    if (payload.cmd === 'plugin_spawn') {
        if (typeof args.nodeId !== 'string' || args.nodeId.length > 128) {
            console.error('[hook] BLOCKED spawn bad nodeId:', args.nodeId);
            return BLOCKED;
        }
        if (typeof args.pluginId !== 'string' || args.pluginId.length > 128) {
            console.error('[hook] BLOCKED spawn bad pluginId:', args.pluginId);
            return BLOCKED;
        }
    }

    if (payload.cmd === 'plugin_render_frame') {
        const w = args.width;
        const h = args.height;
        if (!Number.isInteger(w) || !Number.isInteger(h)) {
            console.error('[hook] BLOCKED frame bad dims:', w, h);
            return BLOCKED;
        }
        if (w <= 0 || h <= 0 || w > 4096 || h > 4096) {
            console.error('[hook] BLOCKED frame out of range:', w, h);
            return BLOCKED;
        }
    }

    return payload;
};