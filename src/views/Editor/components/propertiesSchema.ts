export type PropType = "string" | "number" | "boolean" | "color" | "select";

export interface PropSchema {
    type: PropType;
    label?: string;
    placeholder?: string;
    min?: number;
    max?: number;
    step?: number;
    options?: Array<{ value: string; label: string }>;
}

const ANCHOR_OPTIONS = [
    { value: "TOP", label: "Top" },
    { value: "BOTTOM", label: "Bottom" },
    { value: "LEFT", label: "Left" },
    { value: "RIGHT", label: "Right" },
    { value: "TOP_LEFT", label: "Top Left" },
    { value: "TOP_RIGHT", label: "Top Right" },
    { value: "BOTTOM_LEFT", label: "Bottom Left" },
    { value: "BOTTOM_RIGHT", label: "Bottom Right" },
];

export const PROPERTY_SCHEMA: Record<string, PropSchema> = {
    // ── Booleanos ─────────────────────────────────────────
    underline:              { type: "boolean", label: "Underline" },
    dashedUnderline:        { type: "boolean", label: "Dashed Underline" },
    doubleBorder:           { type: "boolean", label: "Double Border" },
    disjointMembership:     { type: "boolean", label: "Disjoint Membership" },
    overlappingMembership:  { type: "boolean", label: "Overlapping Membership" },
    isSon:                  { type: "boolean", label: "Is Son" },
    noFlow:                 { type: "boolean", label: "No Flow" },
    dashed:                 { type: "boolean", label: "Dashed" },

    // ── Números ───────────────────────────────────────────
    borderWidth:        { type: "number", label: "Border Width",  min: 0, step: 1 },
    fontSize:           { type: "number", label: "Font Size",     min: 6, max: 100, step: 1 },
    textOffset:         { type: "number", label: "Text Offset",   step: 1 },
    textAboveFontSize:  { type: "number", label: "Text Above Size", min: 6, max: 100, step: 1 },
    textBelowFontSize:  { type: "number", label: "Text Below Size", min: 6, max: 100, step: 1 },
    textLeftFontSize:   { type: "number", label: "Text Left Size",  min: 6, max: 100, step: 1 },
    textRightFontSize:  { type: "number", label: "Text Right Size", min: 6, max: 100, step: 1 },
    dashedBorder:       { type: "number", label: "Dashed Border", min: 1, step: 1 },
    thickness:          { type: "number", label: "Thickness",     min: 1, max: 20, step: 1 },
    labelPosition:      { type: "number", label: "Label Position", step: 1 },
    labelFontSize:      { type: "number", label: "Label Size",    min: 6, max: 100, step: 1 },

    // ── Colores ───────────────────────────────────────────
    color:          { type: "color", label: "Color" },
    textAboveColor: { type: "color", label: "Text Above Color" },
    textBelowColor: { type: "color", label: "Text Below Color" },
    textLeftColor:  { type: "color", label: "Text Left Color" },
    textRightColor: { type: "color", label: "Text Right Color" },
    labelColor:     { type: "color", label: "Label Color" },

    // ── Strings ───────────────────────────────────────────
    id:         { type: "string", label: "ID",         placeholder: "identificador único" },
    textAbove:  { type: "string", label: "Text Above", placeholder: "Texto sobre el nodo" },
    textBelow:  { type: "string", label: "Text Below", placeholder: "Texto bajo el nodo" },
    textLeft:   { type: "string", label: "Text Left",  placeholder: "Texto a la izquierda" },
    textRight:  { type: "string", label: "Text Right", placeholder: "Texto a la derecha" },
    label:      { type: "string", label: "Label",      placeholder: "Etiqueta de la conexión" },

    // ── Selects ───────────────────────────────────────────
    fromPoint: { type: "select", label: "From Point", options: ANCHOR_OPTIONS },
    toPoint:   { type: "select", label: "To Point",   options: ANCHOR_OPTIONS },
};

export function getPropSchema(key: string): PropSchema {
    return PROPERTY_SCHEMA[key] ?? { type: "string" };
}

/** Coacciona el valor almacenado al tipo "de editor" (para mostrar en el input). */
export function coerceForEditor(raw: any, schema: PropSchema): any {
    if (raw === undefined || raw === null) {
        switch (schema.type) {
            case "boolean": return false;
            case "number":  return "";
            case "color":   return "";
            case "select":  return schema.options?.[0]?.value ?? "";
            default:        return "";
        }
    }
    switch (schema.type) {
        case "boolean": return raw === true || raw === "true";
        case "number": {
            const n = typeof raw === "number" ? raw : parseFloat(raw);
            return isNaN(n) ? "" : n;
        }
        case "color":  return typeof raw === "string" ? raw : "";
        default:       return String(raw);
    }
}

/** Coacciona el valor editado al tipo de storage (antes de guardar). */
export function coerceForStorage(value: any, schema: PropSchema): any {
    switch (schema.type) {
        case "boolean": return !!value;
        case "number": {
            if (value === "" || value === undefined || value === null) return value;
            const n = typeof value === "number" ? value : parseFloat(value);
            return isNaN(n) ? value : n;
        }
        default:        return value;
    }
}