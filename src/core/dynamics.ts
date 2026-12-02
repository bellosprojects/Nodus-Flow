import {
    evaluateExpression,
    stringifyValue,
    ExprError,
    isReservedWord,
    parse as parseExpr,
    type Expr,
    type Value,
} from "./expr";

interface DynamicNode {
    nodeId: string;
    userId: string;
    value: string;   // título crudo (con backticks)
}

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** Convierte un string crudo a valor tipado (best-effort). */
function coerceNodeValue(raw: string): Value {
    const t = raw.trim();
    if (t === "true") return true;
    if (t === "false") return false;
    if (t === "null") return null;
    if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(t)) return Number(t);
    return raw;
}

/** Extrae bloques `...` de un texto (primer cierre, sin escape). */
function extractCodeBlocks(text: string): Array<{ start: number; end: number; content: string }> {
    const blocks: Array<{ start: number; end: number; content: string }> = [];
    let i = 0;
    while (i < text.length) {
        if (text[i] === "`") {
            const close = text.indexOf("`", i + 1);
            if (close !== -1 && close > i + 1) {
                blocks.push({ start: i, end: close + 1, content: text.slice(i + 1, close) });
                i = close + 1;
                continue;
            }
        }
        i++;
    }
    return blocks;
}

class DynamicsManager {
    private resultsCache = new Map<string, string>();
    private byNodeId = new Map<string, DynamicNode>();
    private byUserId = new Map<string, DynamicNode>();

    // ─────────────────────────────────────────────────────────
    // VALIDACIÓN Y REGISTRO
    // ─────────────────────────────────────────────────────────

    /**
     * Devuelve `null` si el id es válido, o un mensaje de error.
     * `title` es el título actual del nodo (se usa para auto-referencia).
     */
    validateId(userId: string, excludingNodeId: string, title: string): string | null {
        if (!userId) return null;
        if (!IDENT_RE.test(userId)) return `"${userId}" no es un identificador válido`;
        if (isReservedWord(userId)) return `"${userId}" es una palabra reservada`;

        const existing = this.byUserId.get(userId);
        if (existing && existing.nodeId !== excludingNodeId) {
            return `"${userId}" ya está en uso`;
        }

        if (title && this.titleReferences(title, userId)) {
            return `El título ya hace referencia a "${userId}" (auto-referencia)`;
        }

        return null;
    }

    /** Alias booleano por compatibilidad. */
    canAssignId(userId: string, excludingNodeId: string, title = ""): boolean {
        return this.validateId(userId, excludingNodeId, title) === null;
    }

    register(nodeId: string, userId: string | undefined | null, title: string): void {
        this.deleteId(nodeId);
        if (!userId) return;

        const existing = this.byUserId.get(userId);
        if (existing && existing.nodeId !== nodeId) {
            console.warn(`[dynamics] id "${userId}" ya usado por ${existing.nodeId}, se ignora ${nodeId}`);
            return;
        }

        const dn: DynamicNode = { nodeId, userId, value: title || "" };
        this.byNodeId.set(nodeId, dn);
        this.byUserId.set(userId, dn);
        this.resultsCache.clear();
    }

    changedText(nodeId: string, title: string): void {
        const dn = this.byNodeId.get(nodeId);
        if (!dn) return;
        dn.value = title || "";
        this.resultsCache.clear();
    }

    deleteId(nodeId: string): void {
        const dn = this.byNodeId.get(nodeId);
        if (!dn) return;
        if (this.byUserId.get(dn.userId) === dn) this.byUserId.delete(dn.userId);
        this.byNodeId.delete(nodeId);
        this.resultsCache.clear();
    }

    clear(): void {
        this.byNodeId.clear();
        this.byUserId.clear();
        this.resultsCache.clear();
    }

    // ─────────────────────────────────────────────────────────
    // RESOLUCIÓN (API pública)
    // ─────────────────────────────────────────────────────────

    /** Resuelve el contenido de un bloque de código (llamado desde el renderer). */
    getValue(exprKey: string): string {
        if (!exprKey) return "";
        exprKey = exprKey.trim();

        // Fast path: identificador desnudo desconocido → fallback literal
        if (IDENT_RE.test(exprKey) && !isReservedWord(exprKey) && !this.byUserId.has(exprKey)) {
            return exprKey;
        }

        const cached = this.resultsCache.get(exprKey);
        if (cached !== undefined) return cached;

        try {
            const value = this.evaluateExprIn(exprKey, new Set());
            const str = stringifyValue(value);
            this.resultsCache.set(exprKey, str);
            return str;
        } catch (e) {
            const msg = e instanceof ExprError ? e.message : String(e);
            console.warn(`[dynamics] error evaluando "${exprKey}": ${msg}`);
            this.resultsCache.set(exprKey, "#ERR");
            return "#ERR";
        }
    }

    // ─────────────────────────────────────────────────────────
    // RESOLUCIÓN (interna, recursiva con detección de ciclos)
    // ─────────────────────────────────────────────────────────

    private evaluateExprIn(expr: string, seen: Set<string>): Value {
        return evaluateExpression(expr, (name) => {
            const dn = this.byUserId.get(name);
            if (!dn) throw new ExprError(`Identificador desconocido "${name}"`);
            return this.resolveNodeValue(dn.nodeId, seen);
        });
    }

    private resolveNodeValue(nodeId: string, seen: Set<string>): Value {
        const dn = this.byNodeId.get(nodeId);
        if (!dn) throw new ExprError(`Nodo desconocido "${nodeId}"`);

        if (seen.has(nodeId)) {
            throw new ExprError(`Ciclo detectado en "${dn.userId}"`);
        }

        seen.add(nodeId);
        try {
            return this.resolveTitle(dn.value, seen);
        } finally {
            seen.delete(nodeId);
        }
    }

    /**
     * Resuelve un título completo:
     *  - Si es un único bloque `...` → devuelve el valor directo (preserva tipo).
     *  - Si es mixto → concatena los valores stringificados.
     *  - Si no hay bloques → coerciona el texto crudo (55 → number, etc.).
     */
    private resolveTitle(title: string, seen: Set<string>): Value {
        const blocks = extractCodeBlocks(title);

        if (blocks.length === 1 && blocks[0].start === 0 && blocks[0].end === title.length) {
            return this.evaluateExprIn(blocks[0].content.trim(), seen);
        }

        if (blocks.length === 0) {
            return coerceNodeValue(title);
        }

        let result = "";
        let cursor = 0;
        for (const block of blocks) {
            result += title.slice(cursor, block.start);
            const v = this.evaluateExprIn(block.content.trim(), seen);
            result += stringifyValue(v);
            cursor = block.end;
        }
        result += title.slice(cursor);
        return result;   // resultado mixto → string
    }

    // ─────────────────────────────────────────────────────────
    // VERIFICACIÓN DE REFERENCIAS (para validateId)
    // ─────────────────────────────────────────────────────────

    titleReferences(title: string, id: string): boolean {
        for (const block of extractCodeBlocks(title)) {
            try {
                const ast = parseExpr(block.content);
                if (this.astReferences(ast, id)) return true;
            } catch {
                // expresión malformada → no bloquea la asignación
            }
        }
        return false;
    }

    private astReferences(ast: Expr, id: string): boolean {
        switch (ast.kind) {
            case "identifier":
                return ast.name === id;
            case "unary":
                return this.astReferences(ast.operand, id);
            case "binary":
                return this.astReferences(ast.left, id) || this.astReferences(ast.right, id);
            default:
                return false;
        }
    }

    debugList(): DynamicNode[] {
        return [...this.byNodeId.values()];
    }
}

export const dynamicsManager = new DynamicsManager();