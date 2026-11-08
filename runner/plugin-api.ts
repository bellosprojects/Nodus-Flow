export interface PluginListeners {
    onClick?(x: number, y: number): void;
    onMouseMove?(x: number, y: number): void;
    onDoubleClick?(x: number, y: number): void;
    onRightClick?(x: number, y: number): void;
    onMouseUp?(x: number, y: number): void;
    onPropertyChanges?(name: string, value: unknown): void;
}

export interface PluginContext {
    nodeApi?: {
        updateTitle(t: string): void;
        updateProperty(k: string, v: unknown): void;
        resize(w: number, h: number): void;
        invalidateRender(): void; 
    };

    network?: {
        fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
    };

    channels?: {
        writeChannel(id: string, v: unknown): void;
        readChannel(id: string): unknown;
    };
}

export interface PluginInstance {
    render: {
        renderType: 'Skia' | 'HTML';
        renderCanvas?(width: number, height: number): {
            data: Uint8Array | Uint8ClampedArray;
            format?: 0;
        } | {
            encoded: Uint8Array;
            width: number;
            height: number;
            format: 1;
        } | null;
    };

    listeners?: PluginListeners;
    onLoad?(props: Record<string, unknown>, context: PluginContext): void;
    onDestroy?(): void;
}

export type PluginFactory = () => PluginInstance;