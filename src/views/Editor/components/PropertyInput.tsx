import styles from "../Editor.module.css";
import { PropSchema, coerceForEditor } from "./propertiesSchema";

export interface PropertyInputProps {
    schema: PropSchema;
    value: any;
    onChange: (v: any) => void;
    onFocus?: () => void;
    onBlur?: () => void;
}

export const PropertyInput = (props: PropertyInputProps) => {
    const v = () => coerceForEditor(props.value, props.schema);

    switch (props.schema.type) {
        case "boolean":
            return (
                <label class={styles.toggleRow}>
                    <input
                        type="checkbox"
                        checked={v() === true}
                        onChange={(e) => props.onChange(e.currentTarget.checked)}
                        onFocus={props.onFocus}
                        onBlur={props.onBlur}
                    />
                    <span>{v() === true ? "true" : "false"}</span>
                </label>
            );

        case "number":
            return (
                <input
                    type="number"
                    value={v()}
                    min={props.schema.min}
                    max={props.schema.max}
                    step={props.schema.step ?? 1}
                    onFocus={props.onFocus}
                    onInput={(e) => {
                        const raw = e.currentTarget.value;
                        props.onChange(raw === "" ? "" : Number(raw));
                    }}
                    onBlur={props.onBlur}
                    class={styles.numberInput}
                />
            );

        case "color":
            return (
                <div class={styles.colorInputGroup}>
                    <input
                        type="color"
                        value={v() || "#000000"}
                        onFocus={props.onFocus}
                        onInput={(e) => props.onChange(e.currentTarget.value)}
                        onBlur={props.onBlur}
                        class={styles.colorSwatch}
                    />
                    <input
                        type="text"
                        value={v()}
                        onFocus={props.onFocus}
                        onInput={(e) => props.onChange(e.currentTarget.value)}
                        onBlur={props.onBlur}
                        placeholder="#RRGGBB"
                        class={styles.colorTextInput}
                        autocomplete="off"
                        spellcheck="false"
                    />
                </div>
            );

        case "select":
            return (
                <select
                    value={v()}
                    onFocus={props.onFocus}
                    onInput={(e) => props.onChange(e.currentTarget.value)}
                    onBlur={props.onBlur}
                    class={styles.selectInput}
                >
                    {props.schema.options?.map(opt => (
                        <option value={opt.value}>{opt.label}</option>
                    ))}
                </select>
            );

        case "string":
        default:
            return (
                <input
                    type="text"
                    value={v()}
                    placeholder={props.schema.placeholder}
                    onFocus={props.onFocus}
                    onInput={(e) => props.onChange(e.currentTarget.value)}
                    onBlur={props.onBlur}
                    class={styles.textInput}
                    autocomplete="off"
                    autocorrect="off"
                    autocapitalize="off"
                    spellcheck="false"
                />
            );
    }
};