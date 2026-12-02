// src/core/engine.ts
let normalFontData: ArrayBuffer | null = null;
let monospaceFontFata: ArrayBuffer | null = null;

export const getFontData = async () => {
    if (!normalFontData) {
        const response = await fetch('/fonts/Inter-Regular.ttf');
        normalFontData = await response.arrayBuffer();
    }

    if(!monospaceFontFata) {
        const response = await fetch('/fonts/pointfree.ttf');
        monospaceFontFata = await response.arrayBuffer();
    }

    return [normalFontData, monospaceFontFata];
};