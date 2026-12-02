import { 
    createSignal, 
    For, 
    Match, 
    Show, 
    Switch, 
    createMemo 
} from "solid-js";

import { 
    activeNode, 
    finalizeNodePosition, 
    finalizeNodeSize, 
    showPropertiesPanel, 
    updateNodeColor, 
    updateNodeOpacity, 
    updateNodePosition, 
    updateNodeRadius, 
    updateNodeSize, 
    changeNodeStyle, 
    Node, 
    addNodeProperty 
} from "../../../models/nodes";

import { isEditPanelOpen } from "../Editor";

import deleteIcon from "../../../assets/delete.svg";

import styles from "../Editor.module.css";

import { 
    addConnectionProperty, 
    selectedConnection, 
    selectedConnectionId 
} from "../../../models/connections";

import { 
    actionUpdateNodeColor, 
    actionUpdateNodeOpacity, 
    actionUpdateNodeRadius, 
    actionChangeNodeStyle,
    actionSetNodeProperty,
    actionDeleteNodeProperty,
    actionSetConnectionProperty,
    actionDeleteConnectionProperty,
    actionFinalizeNodeResize,
    actionFinalizeNodeMove
} from "../../../core/actions";

import { 
    coerceForStorage, 
    getPropSchema, 
    PROPERTY_SCHEMA 
} from "./propertiesSchema";

import { PropertyInput } from "./PropertyInput";

export const [propertiesView, setPropertiesView] = createSignal<"base" | "advanced">("base");

// Variables para almacenar los valores antes del cambio
let widthSnapshot = 0;
let heightSnapshot = 0;
let xSnapshot = 0;
let ySnapshot = 0;

export const BaseProperties = (props: {node: Node}) => {
    const { node } = props;

    // Manejadores para Width
    const handleWidthFocus = () => {
        widthSnapshot = node.width;
    };

    const handleWidthChange = (e: Event) => {
        const newWidth = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newWidth)) return;
        updateNodeSize(node.id, newWidth, node.height);
    };

    const handleWidthBlur = (e: Event) => {
        const newWidth = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newWidth)) return;
        
        if (widthSnapshot !== newWidth) {
            actionFinalizeNodeResize(node.id, widthSnapshot, node.height, node.x, node.y);
        }
        finalizeNodeSize(node.id);
        widthSnapshot = 0;
    };

    // Manejadores para Height
    const handleHeightFocus = () => {
        heightSnapshot = node.height;
    };

    const handleHeightChange = (e: Event) => {
        const newHeight = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newHeight)) return;
        updateNodeSize(node.id, node.width, newHeight);
    };

    const handleHeightBlur = (e: Event) => {
        const newHeight = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newHeight)) return;
        
        if (heightSnapshot !== newHeight) {
            actionFinalizeNodeResize(node.id, node.width, heightSnapshot, node.x, node.y);
        }
        finalizeNodeSize(node.id);
        heightSnapshot = 0;
    };

    // Manejadores para X
    const handleXFocus = () => {
        xSnapshot = node.x;
    };

    const handleXChange = (e: Event) => {
        const newX = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newX)) return;
        updateNodePosition(node.id, newX - node.x, 0);
    };

    const handleXBlur = (e: Event) => {
        const newX = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newX)) return;
        
        if (xSnapshot !== newX) {
            actionFinalizeNodeMove(node.id, xSnapshot, node.y);
        }
        finalizeNodePosition(node.id);
        xSnapshot = 0;
    };

    // Manejadores para Y
    const handleYFocus = () => {
        ySnapshot = node.y;
    };

    const handleYChange = (e: Event) => {
        const newY = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newY)) return;
        updateNodePosition(node.id, 0, newY - node.y);
    };

    const handleYBlur = (e: Event) => {
        const newY = parseInt((e.target as HTMLInputElement).value);
        if (isNaN(newY)) return;
        
        if (ySnapshot !== newY) {
            actionFinalizeNodeMove(node.id, node.x, ySnapshot);
        }
        finalizeNodePosition(node.id);
        ySnapshot = 0;
    };

    // Manejador para Color
    let colorSnapshot = "";
    const handleColorFocus = () => {
        colorSnapshot = node.color;
    };

    const handleColorChange = (e: Event) => {
        const newColor = (e.target as HTMLInputElement).value;
        updateNodeColor(node.id, newColor);
    };

    const handleColorBlur = (e: Event) => {
        const newColor = (e.target as HTMLInputElement).value;
        if (colorSnapshot !== newColor) {
            actionUpdateNodeColor(node.id, colorSnapshot, newColor);
        }
    };

    // Manejador para Opacity
    let opacitySnapshot = 0;
    const handleOpacityFocus = () => {
        opacitySnapshot = node.opacity;
    };

    const handleOpacityChange = (e: Event) => {
        const newOpacity = parseFloat((e.target as HTMLInputElement).value);
        updateNodeOpacity(node.id, newOpacity);
    };

    const handleOpacityBlur = (e: Event) => {
        const newOpacity = parseFloat((e.target as HTMLInputElement).value);
        if (opacitySnapshot !== newOpacity) {
            actionUpdateNodeOpacity(node.id, opacitySnapshot, newOpacity);
        }
    };

    // Manejador para Radius
    let radiusSnapshot = 0;
    const handleRadiusFocus = () => {
        radiusSnapshot = node.radius;
    };

    const handleRadiusChange = (e: Event) => {
        const newRadius = parseFloat((e.target as HTMLInputElement).value);
        updateNodeRadius(node.id, newRadius);
    };

    const handleRadiusBlur = (e: Event) => {
        const newRadius = parseFloat((e.target as HTMLInputElement).value);
        if (radiusSnapshot !== newRadius) {
            actionUpdateNodeRadius(node.id, radiusSnapshot, newRadius);
        }
    };

    // Manejador para Style
    let styleSnapshot = 0;
    const handleStyleFocus = () => {
        styleSnapshot = node.style;
    };

    const handleStyleChange = (e: Event) => {
        const newStyle = parseInt((e.target as HTMLInputElement).value);
        changeNodeStyle(node.id, newStyle);
    };

    const handleStyleBlur = (e: Event) => {
        const newStyle = parseInt((e.target as HTMLInputElement).value);
        if (styleSnapshot !== newStyle) {
            actionChangeNodeStyle(node.id, styleSnapshot, newStyle);
        }
    };

    return (
        <>
            <section class="prop-section">
                <label>Dimensions</label>
                <div class="input-grid">
                    <div class="input-group">
                        <span class="unit">W</span>
                        <input 
                            type="number" 
                            value={Math.round(node.width)} 
                            onFocus={handleWidthFocus}
                            onInput={handleWidthChange}
                            onBlur={handleWidthBlur}
                        />
                    </div>
                    <div class="input-group">
                        <span class="unit">H</span>
                        <input 
                            type="number" 
                            value={Math.round(node.height)} 
                            onFocus={handleHeightFocus}
                            onInput={handleHeightChange}
                            onBlur={handleHeightBlur}
                        />
                    </div>
                </div>
            </section>

            <section class="prop-section">
                <label>Coordenadas</label>
                <div class="input-grid">
                    <div class="input-group">
                        <span class="unit">X</span>
                        <input 
                            type="number" 
                            value={Math.round(node.x)} 
                            onFocus={handleXFocus}
                            onInput={handleXChange}
                            onBlur={handleXBlur}
                        />
                    </div>
                    <div class="input-group">
                        <span class="unit">Y</span>
                        <input 
                            type="number" 
                            value={Math.round(node.y)} 
                            onFocus={handleYFocus}
                            onInput={handleYChange}
                            onBlur={handleYBlur}
                        />
                    </div>
                </div>
            </section>

            <section class="prop-section">
                <label>Color</label>
                <div class="input-group">
                    <input
                        type="color" 
                        value={node.color}
                        onFocus={handleColorFocus}
                        onInput={handleColorChange}
                        onBlur={handleColorBlur}
                    />
                </div>
            </section>

            <section class="prop-section">
                <label>Opacity</label>
                <div class="input-group">
                    <input type="range" 
                        min={"0"} max={"1"}
                        step={"0.01"} 
                        style={{width: "100%"}}
                        value={node.opacity}
                        onFocus={handleOpacityFocus}
                        onInput={handleOpacityChange}
                        onBlur={handleOpacityBlur}
                        />
                </div>
            </section>

            <section class="prop-section">
                <label>Radius</label>
                <div class="input-group">
                    <input type="range"
                        min={"0"}
                        max={Math.min(node.height, node.width) / 2}
                        style={{width: "100%"}}
                        step={"1"}
                        value={node.radius}
                        onFocus={handleRadiusFocus}
                        onInput={handleRadiusChange}
                        onBlur={handleRadiusBlur}
                        disabled={node.style !== 1}
                    />
                </div>
            </section>

            <section class="prop-section">
                <label>Style</label>
                <div class="input-group">
                    <select value={node.style} 
                        onFocus={handleStyleFocus}
                        onInput={handleStyleChange}
                        onBlur={handleStyleBlur}
                        class={styles.styleSelect}>
                        <option value={1}>Rectangle</option>
                        <option value={2}>Ellipse</option>
                        <option value={3}>Diamond</option>
                    </select>
                </div>
            </section>
        </>
    );
}

const AdvancedPropertiesAdder = (props: { nodeId: string }) => {
    const { nodeId } = props;
    const [newPropKey, setNewPropKey] = createSignal("");
    const [newPropValue, setNewPropValue] = createSignal<any>("");

    const currentSchema = () => getPropSchema(newPropKey());

    const addProperty = () => {
        const key = newPropKey().trim();
        if (key === "") return;

        const schema = currentSchema();
        const value = coerceForStorage(newPropValue(), schema);

        actionSetNodeProperty(nodeId, key, value);

        setNewPropKey("");
        setNewPropValue("");
    };

    const suggestedProps = Object.keys(PROPERTY_SCHEMA);

    return (
        <div class={styles.formAddProperty} style={{ margin: "10px 0" }}>
            <input
                type="text"
                list="suggestedProps"
                placeholder="Property Key"
                value={newPropKey()}
                onInput={(e) => setNewPropKey(e.currentTarget.value)}
                class={styles.inputAddProperty}
                autocomplete="off"
                spellcheck="false"
            />
            <datalist id="suggestedProps">
                {suggestedProps.map((prop) => <option value={prop} />)}
            </datalist>

            <PropertyInput
                schema={currentSchema()}
                value={newPropValue()}
                onChange={(v) => setNewPropValue(v)}
            />

            <button
                onClick={addProperty}
                style={{
                    width: "100%",
                    background: "rgba(255,255,255,0.1)",
                    color: "white",
                    border: "none",
                    padding: "4px 0",
                    "border-radius": "4px",
                    cursor: "pointer"
                }}
            >
                Add Property
            </button>
        </div>
    );
};

export const AdvancedProperties = (props: { node: Node }) => {
    const { node } = props;

    let propertySnapshots: Map<string, any> = new Map();

    const handlePropertyFocus = (key: string) => {
        propertySnapshots.set(key, node.properties[key]);
    };

    const handlePropertyChange = (key: string, value: any) => {
        const schema = getPropSchema(key);
        const coerced = coerceForStorage(value, schema);
        addNodeProperty(node.id, key, coerced);
    };

    const handlePropertyBlur = (key: string) => {
        const oldValue = propertySnapshots.get(key);
        const newValue = node.properties[key];
        if (oldValue !== newValue) {
            actionSetNodeProperty(node.id, key, newValue);
        }
        propertySnapshots.delete(key);
    };

    return (
        <>
            <AdvancedPropertiesAdder nodeId={node.id} />

            <For each={Object.keys(node.properties)}>
                {(key) => {
                    const schema = getPropSchema(key);
                    return (
                        <section class="prop-section">
                            <label>{schema.label ?? key}</label>
                            <div class={styles.advancedPropertyRow}>
                                <PropertyInput
                                    schema={schema}
                                    value={node.properties[key]}
                                    onChange={(v) => handlePropertyChange(key, v)}
                                    onFocus={() => handlePropertyFocus(key)}
                                    onBlur={() => handlePropertyBlur(key)}
                                />
                                <img
                                    src={deleteIcon}
                                    alt="Delete"
                                    class={styles.deletePropertyIcon}
                                    onClick={() => actionDeleteNodeProperty(node.id, key)}
                                />
                            </div>
                        </section>
                    );
                }}
            </For>
        </>
    );
};

const ConnectionPropertiesAdder = (props: { connId: string }) => {
    const { connId } = props;
    const [newPropKey, setNewPropKey] = createSignal("");
    const [newPropValue, setNewPropValue] = createSignal<any>("");

    const currentSchema = () => getPropSchema(newPropKey());

    const addProperty = () => {
        const key = newPropKey().trim();
        if (key === "") return;

        const schema = currentSchema();
        const value = coerceForStorage(newPropValue(), schema);

        actionSetConnectionProperty(connId, key, value);

        setNewPropKey("");
        setNewPropValue("");
    };

    const suggestedProps = Object.keys(PROPERTY_SCHEMA);

    return (
        <div class={styles.formAddProperty} style={{ margin: "10px 0" }}>
            <input
                type="text"
                list="suggestedConnectionProps"
                placeholder="Property Key"
                value={newPropKey()}
                onInput={(e) => setNewPropKey(e.currentTarget.value)}
                class={styles.inputAddProperty}
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
            />
            <datalist id="suggestedConnectionProps">
                {suggestedProps.map((prop) => <option value={prop} />)}
            </datalist>

            <PropertyInput
                schema={currentSchema()}
                value={newPropValue()}
                onChange={(v) => setNewPropValue(v)}
            />

            <button
                onClick={addProperty}
                style={{
                    width: "100%",
                    background: "rgba(255,255,255,0.1)",
                    color: "white",
                    border: "none",
                    padding: "4px 0",
                    "border-radius": "4px",
                    cursor: "pointer"
                }}
            >
                Add Property
            </button>
        </div>
    );
};

const ConnectionProperties = () => {
    const conn = createMemo(() => selectedConnection());

    let propertySnapshots: Map<string, any> = new Map();

    const handlePropertyFocus = (key: string) => {
        if (!conn()) return;
        propertySnapshots.set(key, conn()!.properties?.[key]);
    };

    const handlePropertyChange = (key: string, value: any) => {
        if (!conn()) return;
        const schema = getPropSchema(key);
        const coerced = coerceForStorage(value, schema);
        addConnectionProperty(conn()!.id, key, coerced, false);
    };

    const handlePropertyBlur = (key: string) => {
        if (!conn()) return;
        const oldValue = propertySnapshots.get(key);
        const newValue = conn()!.properties?.[key];
        if (oldValue !== newValue) {
            actionSetConnectionProperty(conn()!.id, key, newValue, oldValue);
        }
        propertySnapshots.delete(key);
    };

    if (!conn()) return null;

    return (
        <div class={styles.propertiesScroll}>
            <div class={styles.formAddProperty} style={{ margin: "10px 0" }}>
                <ConnectionPropertiesAdder connId={conn()!.id} />

                <For each={Object.keys(conn()!.properties ?? {})}>
                    {(key) => {
                        const schema = getPropSchema(key);
                        return (
                            <section class="prop-section">
                                <label>{schema.label ?? key}</label>
                                <div class={styles.advancedPropertyRow}>
                                    <PropertyInput
                                        schema={schema}
                                        value={conn()!.properties?.[key]}
                                        onChange={(v) => handlePropertyChange(key, v)}
                                        onFocus={() => handlePropertyFocus(key)}
                                        onBlur={() => handlePropertyBlur(key)}
                                    />
                                    <img
                                        src={deleteIcon}
                                        alt="Delete"
                                        class={styles.deletePropertyIcon}
                                        onClick={() => actionDeleteConnectionProperty(conn()!.id, key)}
                                    />
                                </div>
                            </section>
                        );
                    }}
                </For>
            </div>
        </div>
    );
};

export const Properties = () => {
    const node = activeNode();

    return (
        <Show when={showPropertiesPanel() && isEditPanelOpen()}>
            <div class={styles.propertiesPanel}>
                <header>
                    <span class="property-title">Properties Panel</span>
                </header>

                <Show when={selectedConnectionId() !== null}>
                    <ConnectionProperties/>
                </Show>

                <Show when={selectedConnectionId() === null && node}>
                    <span class="property-object">Object: {node!.id}</span>

                    <div class={styles.propertiesToggler}>
                        <button 
                            class={propertiesView() === "base" ? styles.active : ""}
                            onClick={() => setPropertiesView("base")}
                        >
                            Basic
                        </button>
                        <button 
                            class={propertiesView() === "advanced" ? styles.active : ""}
                            onClick={() => setPropertiesView("advanced")}
                        >
                            Advanced
                        </button>
                    </div>

                    <div class={styles.propertiesScroll}>
                        <Switch>
                            <Match when={propertiesView() === "base"}>
                                <BaseProperties node={node!} />
                            </Match>
                            <Match when={propertiesView() === "advanced"}>
                                <AdvancedProperties node={node!} />
                            </Match>
                        </Switch>
                    </div>
                </Show>
            </div>
        </Show>
    );
};