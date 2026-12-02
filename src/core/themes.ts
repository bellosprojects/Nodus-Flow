import { createSignal } from "solid-js";

export interface Theme {
    id: number;
    nombre: string;
    text: string;               // Texto normal
    textAcent: string;          // Texto Resaltado
    minorText: string;          // Texto secundario 
    background: string;         // Fondo del Canvas
    neutro: string;             // Fondo de botones o inputs
    border: string;             // Borde de paneles
    shadow: string;             // Sombra de paeles o items
    panel: string;              // Color de paneles superpuestos
    icons: string;              // Color se iconos (no seleccionados)
    selectedIcons: string;      // Color de iconos (seleccionados)
    hoverIcons: string;         // Color de iconos (mouse encima)
    scrollbar: string;          // Color de scrollbar
    scrollbarHover: string;     // Color de scrollbar (mouse encima)
    selectionRect: string;      // Color de recuadro de seleccion
    selectionBorder: string;    // Color de recuadro de seleccion (borde)
    tempConnection: string;     // Color de conexion (mientras se dibuja)
    resizeNet: string;          // Color del recuadro de redimensionado
    dots: string;               // Color de puntos de anclaje
    activeDots: string;         // Color de punto de anclaje seleccionado
    dotsBorder: string;         // Borde de los puntos de anclaje
    consolePanel: string;       // Fondo de la consola
    overlay: string;            // Fondo de overlays
    warning?: string;           // Advertencias
    error?: string;             // Errores
    success?: string;           // Exitos
}

interface CozyPalette {
    background: string;
    surface: string;
    text: string;
    accent: string;
    muted: string;
    light?: boolean;
}

const rgba = (hex: string, alpha: number) => {
    const value = hex.slice(1);
    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    return `rgba(${red},${green},${blue},${alpha})`;
};

const makeCozyTheme = (id: number, nombre: string, palette: CozyPalette): Theme => {
    const light = palette.light ?? false;
    return {
        id,
        nombre,
        text: palette.text,
        textAcent: palette.accent,
        minorText: palette.muted,
        background: palette.background,
        neutro: rgba(palette.surface, light ? 0.68 : 0.2),
        border: rgba(palette.text, light ? 0.13 : 0.12),
        shadow: rgba("#000000", light ? 0.12 : 0.4),
        panel: rgba(palette.surface, light ? 0.88 : 0.58),
        icons: palette.muted,
        selectedIcons: palette.accent,
        hoverIcons: palette.text,
        scrollbar: rgba(palette.muted, 0.45),
        scrollbarHover: rgba(palette.accent, 0.78),
        selectionRect: rgba(palette.accent, 0.16),
        selectionBorder: rgba(palette.accent, 0.7),
        tempConnection: palette.accent,
        resizeNet: palette.accent,
        dots: palette.accent,
        activeDots: palette.accent,
        dotsBorder: palette.text,
        consolePanel: rgba(palette.background, 0.97),
        overlay: rgba(palette.background, 0.92),
        warning: light ? "#8A651F" : "#E4C47A",
        error: light ? "#A34F4B" : "#E89A95",
        success: light ? "#47744E" : "#9CC89D"
    };
};

export const TEMAS : Theme[] = [
    {
        id: 1,
        nombre: "Neon",
        text: "#E0F4F0",
        textAcent: "#44E0F2",
        minorText: "#aaa",
        background: "#0B2027", //0A0E1A
        neutro: "#44E0F210",
        border: "rgba(255,255,255,0.06)",
        shadow: "rgba(0,25,25,0.8)",
        panel: "rgba(255,255,255,0.05)",
        selectionRect: "rgba(200,210,240,0.1)",
        selectionBorder: "rgba(200, 240, 240, 0.5)",
        icons: "#999",
        selectedIcons: "#42E9F6",
        hoverIcons: "#eef",
        overlay: "#011",
        scrollbar: "rgba(255,255,255,0.4)",
        scrollbarHover: "rgba(255,255,255,0.7)",
        consolePanel: "#001111ED",
        tempConnection: "#7DD",
        dots: "#cff",
        resizeNet: "#AED",
        dotsBorder: "#899",
        activeDots: "#3AC"
    },
    {
        id: 2,
        nombre: "Snake",
        text: "#EFF2D2",
        textAcent: "#637F53",
        minorText: "#888",
        background: "#031402",
        neutro: "#435F3310",
        border: "rgba(255,255,205,0.06)",
        shadow: "rgba(25,25,20,0.84)",
        panel: "rgba(255,255,205,0.05)",
        selectionRect: "rgba(240,240,210,0.12)",
        selectionBorder: "rgba(240, 240, 200, 0.42)",
        icons: "#888",
        selectedIcons: "#887F23",
        hoverIcons: "#eca",
        overlay: "#101102",
        scrollbar: "rgba(255,205,255,0.4)",
        scrollbarHover: "rgba(255,205,255,0.7)",
        consolePanel: "#040900F4",
        tempConnection: "#DD8",
        dots: "#fca",
        resizeNet: "#FCF",
        dotsBorder: "#221",
        activeDots: "#884"
    },
    makeCozyTheme(3, "Toasted Coffee", {
        background: "#2C2723",
        surface: "#4A3F36",
        text: "#F2E6D8",
        accent: "#D8A66A",
        muted: "#B7A898"
    }),
    makeCozyTheme(4, "Sage Garden", {
        background: "#222D28",
        surface: "#39483F",
        text: "#E5EADF",
        accent: "#A9C6A0",
        muted: "#A9B6AA"
    }),
    makeCozyTheme(5, "Lavender Hour", {
        background: "#2C2733",
        surface: "#453B4A",
        text: "#EFE8F2",
        accent: "#C6A6D8",
        muted: "#B8AEBF"
    }),
    makeCozyTheme(6, "Evening Tide", {
        background: "#1F2D35",
        surface: "#354A53",
        text: "#E4EEF0",
        accent: "#8EC5D2",
        muted: "#A4B8BC"
    }),
    makeCozyTheme(7, "Linen Morning", {
        background: "#F2EEE5",
        surface: "#FFF9EF",
        text: "#453C34",
        accent: "#8A5E3D",
        muted: "#6D645B",
        light: true
    }),
    makeCozyTheme(8, "Clay Hearth", {
        background: "#F1E7E1",
        surface: "#FFF6F0",
        text: "#4C3B37",
        accent: "#965246",
        muted: "#6D5B55",
        light: true
    }),
    makeCozyTheme(9, "Olive Grove", {
        background: "#E8EEE4",
        surface: "#F7FAF3",
        text: "#374237",
        accent: "#526D48",
        muted: "#5D695D",
        light: true
    }),
    makeCozyTheme(10, "Misty Blue", {
        background: "#E8EEF2",
        surface: "#F7FAFC",
        text: "#34434C",
        accent: "#466B80",
        muted: "#5D6C74",
        light: true
    })
];

const [appTheme, setAppTheme] = createSignal<Theme>(TEMAS[1]);

export { appTheme };

export function applyTheme(themeId: number) {

    const root = document.documentElement;
    const theme = TEMAS.find(t => t.id == themeId);

    if (!theme || !root) return;

    root.style.setProperty('--color-text', theme.text);
    root.style.setProperty('--color-textAcent', theme.textAcent);
    root.style.setProperty('--color-minorText', theme.minorText);
    root.style.setProperty('--color-background', theme.background);
    root.style.setProperty('--color-neutro', theme.neutro);
    root.style.setProperty('--color-border', theme.border);
    root.style.setProperty('--color-shadow', theme.shadow);
    root.style.setProperty('--color-panel', theme.panel);
    root.style.setProperty('--color-icons', theme.icons);
    root.style.setProperty('--color-selectedIcons', theme.selectedIcons);
    root.style.setProperty('--color-hoverIcons', theme.hoverIcons);
    root.style.setProperty('--color-scrollbar', theme.scrollbar);
    root.style.setProperty('--color-scrollbarHover', theme.scrollbarHover);
    root.style.setProperty('--color-selectionRect', theme.selectionRect);
    root.style.setProperty('--color-selectionBorder', theme.selectionBorder);
    root.style.setProperty('--color-tempConnection', theme.tempConnection);
    root.style.setProperty('--color-resizeNet', theme.resizeNet);
    root.style.setProperty('--color-dots', theme.dots);
    root.style.setProperty('--color-dotsBorder', theme.dotsBorder);
    root.style.setProperty('--color-activeDots', theme.activeDots);
    root.style.setProperty('--color-consolePanel', theme.consolePanel);
    root.style.setProperty('--color-overlay', theme.overlay);
    root.style.setProperty('--color-warning', theme.warning || "#CA2");
    root.style.setProperty('--color-error', theme.error || "#E23");
    root.style.setProperty('--color-success', theme.success || "#2B8");

    localStorage.setItem("paleta-seleccionada", themeId.toString());

    setAppTheme(theme);
}

export function loadTheme() {

    const savedTheme = localStorage.getItem("paleta-seleccionada");

    applyTheme(Number(savedTheme || "1"));
}