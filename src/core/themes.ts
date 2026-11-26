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

const TEMAS : Theme[] = [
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
    }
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
    root.style.setProperty('--color-texshadowt', theme.shadow);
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