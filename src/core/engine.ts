// src/core/engine.ts
let interFontData: ArrayBuffer | null = null;
let jetbrainsFontata: ArrayBuffer | null = null;

export const getFontData = async () => {
    if (!interFontData) {
        const response = await fetch('/fonts/Inter-Regular.ttf');
        interFontData = await response.arrayBuffer();
    }

    if(!jetbrainsFontata) {
        const response = await fetch('/fonts/jet_brains_mono_regular.ttf');
        jetbrainsFontata = await response.arrayBuffer();
    }

    return [interFontData, jetbrainsFontata];
};