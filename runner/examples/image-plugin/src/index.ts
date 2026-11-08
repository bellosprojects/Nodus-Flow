interface NetworkFetch {
    (input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
interface NodeApi {
    updateTitle(t: string): void;
    updateProperty(k: string, v: unknown): void;
    resize(w: number, h: number): void;
    invalidateRender(): void;
}
interface PluginContext {
    nodeApi?: NodeApi;
    network?: { fetch: NetworkFetch };
}

const DEFAULT_IMAGE_URL = 'https://cdn-icons-png.flaticon.com/512/559/559907.png';

export default function createImagePlugin() {
    let imageUrl = '';
    let cachedBytes: Uint8Array | null = null;
    let cachedW = 0;
    let cachedH = 0;
    let loadToken = 0;
    let destroyed = false;

    let networkFetch: NetworkFetch | null = null;
    let nodeApi: NodeApi | undefined;

    async function loadImage(url: string) {
        if (!networkFetch || destroyed) return;
        const token = ++loadToken;
        try {
            const response = await networkFetch(url);
            if (destroyed || token !== loadToken) return;
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const blob = await response.blob();
            if (destroyed || token !== loadToken) return;

            const bitmap = await createImageBitmap(blob);
            cachedW = bitmap.width;
            cachedH = bitmap.height;
            bitmap.close();

            cachedBytes = new Uint8Array(await blob.arrayBuffer());
            if (destroyed || token !== loadToken) return;

            console.log(`[image-plugin] loaded ${url} (${cachedW}x${cachedH})`);
            nodeApi?.invalidateRender();
        } catch (e) {
            console.error(`[image-plugin] load failed for ${url}:`, e);
            if (token === loadToken) {
                cachedBytes = null;
                cachedW = 0;
                cachedH = 0;
                nodeApi?.invalidateRender();  
            }
        }
    }

    return {
        render: {
            renderType: 'Skia' as const,
            renderCanvas(_width: number, _height: number) {
                if (!cachedBytes) return null;
                return {
                    encoded: cachedBytes,
                    width: cachedW,
                    height: cachedH,
                    format: 1 as const,
                };
            },
        },
        onLoad(props: Record<string, unknown>, context: PluginContext) {
            networkFetch = context.network?.fetch ?? null;
            nodeApi = context.nodeApi;
            imageUrl = (props.imageUrl as string) || '';
            if (!imageUrl) {
                imageUrl = DEFAULT_IMAGE_URL;
                nodeApi?.updateProperty('imageUrl', DEFAULT_IMAGE_URL);
            }
            if (imageUrl) void loadImage(imageUrl);
        },
        listeners: {
            onPropertyChanges(name: string, value: unknown) {
                if (name !== 'imageUrl') return;
                const newUrl = (value as string) || '';
                imageUrl = newUrl;
                if (newUrl) {
                    void loadImage(newUrl);
                } else {
                    cachedBytes = null;
                    cachedW = 0;
                    cachedH = 0;
                    nodeApi?.invalidateRender();
                }
            },
        },
        onDestroy() {
            destroyed = true;
            loadToken++;
            cachedBytes = null;
        },
    };
}