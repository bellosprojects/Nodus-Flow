// src/core/expr.ts
//
// Evaluador de expresiones para bloques de código dinámicos.
// Pipeline: tokenize() -> Parser -> evaluate()
//
// Valores soportados:
//   number   55, 3.14, -2
//   string   "hola", 'hola'
//   boolean  true, false
//   null
//
// Operadores:
//   aritméticos:  + - * / % ^
//   comparación:  = != < > <= >= in
//   lógicos:      not and or
//
// Sin propiedad `.`, sin asignación, sin funciones (por ahora).

export type Value = number | string | boolean | null;

export class ExprError extends Error {
    constructor(message: string, public readonly pos?: number) {
        super(pos !== undefined ? `${message} (at ${pos})` : message);
        this.name = "ExprError";
    }
}

// ─────────────────────────────────────────────────────────────────────
// 1. TOKENIZER
// ─────────────────────────────────────────────────────────────────────

export type TokenType =
    | "NUMBER" | "STRING" | "IDENT"
    | "TRUE" | "FALSE" | "NULL"
    | "AND" | "OR" | "NOT" | "IN"
    | "PLUS" | "MINUS" | "STAR" | "SLASH" | "CARET" | "PERCENT"
    | "EQ" | "NEQ" | "LT" | "GT" | "LEQ" | "GEQ"
    | "LPAREN" | "RPAREN"
    | "EOF";

export interface Token {
    type: TokenType;
    value: string;
    pos: number;
}

const KEYWORDS: Record<string, TokenType> = {
    true: "TRUE", false: "FALSE", null: "NULL",
    and: "AND", or: "OR", not: "NOT", in: "IN",
};

const SINGLE_CHAR: Record<string, TokenType> = {
    "+": "PLUS", "-": "MINUS", "*": "STAR", "/": "SLASH",
    "^": "CARET", "%": "PERCENT",
    "<": "LT", ">": "GT", "=": "EQ",
    "(": "LPAREN", ")": "RPAREN",
};

const ESCAPES: Record<string, string> = {
    n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'", "0": "\0",
};

export function tokenize(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;

    while (i < input.length) {
        const c = input[i];

        if (/\s/.test(c)) { i++; continue; }

        // Número
        if (/\d/.test(c) || (c === "." && /\d/.test(input[i + 1] ?? ""))) {
            const start = i;
            while (i < input.length && /[\d.]/.test(input[i])) i++;
            const raw = input.slice(start, i);
            if (!/^\d+(\.\d+)?$|^\.\d+$/.test(raw)) {
                throw new ExprError(`Número inválido "${raw}"`, start);
            }
            tokens.push({ type: "NUMBER", value: raw, pos: start });
            continue;
        }

        // String
        if (c === '"' || c === "'") {
            const quote = c;
            const start = i;
            i++;
            let value = "";
            let closed = false;
            while (i < input.length) {
                const ch = input[i];
                if (ch === quote) { closed = true; i++; break; }
                if (ch === "\\" && i + 1 < input.length) {
                    const esc = input[i + 1];
                    value += ESCAPES[esc] ?? esc;
                    i += 2;
                } else {
                    value += ch;
                    i++;
                }
            }
            if (!closed) throw new ExprError("String sin cerrar", start);
            tokens.push({ type: "STRING", value, pos: start });
            continue;
        }

        // Identificador o palabra clave
        if (/[a-zA-Z_]/.test(c)) {
            const start = i;
            while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) i++;
            const word = input.slice(start, i);
            const kw = KEYWORDS[word];
            tokens.push({ type: kw ?? "IDENT", value: word, pos: start });
            continue;
        }

        // Operadores de dos caracteres
        const two = input.slice(i, i + 2);
        if (two === "!=") { tokens.push({ type: "NEQ", value: "!=", pos: i }); i += 2; continue; }
        if (two === ">=") { tokens.push({ type: "GEQ", value: ">=", pos: i }); i += 2; continue; }
        if (two === "<=") { tokens.push({ type: "LEQ", value: "<=", pos: i }); i += 2; continue; }

        // Operadores de un carácter
        const single = SINGLE_CHAR[c];
        if (single) { tokens.push({ type: single, value: c, pos: i }); i++; continue; }

        throw new ExprError(`Carácter inesperado "${c}"`, i);
    }

    tokens.push({ type: "EOF", value: "", pos: input.length });
    return tokens;
}

// ─────────────────────────────────────────────────────────────────────
// 2. PARSER — AST
// ─────────────────────────────────────────────────────────────────────

export type Expr =
    | { kind: "number"; value: number }
    | { kind: "string"; value: string }
    | { kind: "boolean"; value: boolean }
    | { kind: "null" }
    | { kind: "identifier"; name: string }
    | { kind: "unary"; op: "-" | "not"; operand: Expr }
    | { kind: "binary"; op: BinaryOp; left: Expr; right: Expr };

export type BinaryOp =
    | "+" | "-" | "*" | "/" | "%" | "^"
    | "=" | "!=" | "<" | ">" | "<=" | ">=" | "in"
    | "and" | "or";

const COMPARISON_OPS: TokenType[] = ["EQ", "NEQ", "LT", "GT", "LEQ", "GEQ", "IN"];

class Parser {
    private pos = 0;

    constructor(private readonly tokens: Token[]) {}

    private peek(): Token { return this.tokens[this.pos]; }
    private advance(): Token { return this.tokens[this.pos++]; }

    private expect(type: TokenType, what?: string): Token {
        const t = this.peek();
        if (t.type !== type) {
            throw new ExprError(
                `Se esperaba ${what ?? type}, se encontró "${t.value || t.type}"`,
                t.pos
            );
        }
        return this.advance();
    }

    parse(): Expr {
        const expr = this.parseOr();
        if (this.peek().type !== "EOF") {
            throw new ExprError(
                `Token inesperado "${this.peek().value}"`,
                this.peek().pos
            );
        }
        return expr;
    }

    private parseOr(): Expr {
        let left = this.parseAnd();
        while (this.peek().type === "OR") {
            this.advance();
            const right = this.parseAnd();
            left = { kind: "binary", op: "or", left, right };
        }
        return left;
    }

    private parseAnd(): Expr {
        let left = this.parseNot();
        while (this.peek().type === "AND") {
            this.advance();
            const right = this.parseNot();
            left = { kind: "binary", op: "and", left, right };
        }
        return left;
    }

    private parseNot(): Expr {
        if (this.peek().type === "NOT") {
            this.advance();
            return { kind: "unary", op: "not", operand: this.parseNot() };
        }
        return this.parseComparison();
    }

    private parseComparison(): Expr {
        let left = this.parseAdditive();
        while (COMPARISON_OPS.includes(this.peek().type)) {
            const op = this.advance().value as BinaryOp;
            const right = this.parseAdditive();
            left = { kind: "binary", op, left, right };
        }
        return left;
    }

    private parseAdditive(): Expr {
        let left = this.parseMultiplicative();
        while (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
            const op = this.advance().value as BinaryOp;
            const right = this.parseMultiplicative();
            left = { kind: "binary", op, left, right };
        }
        return left;
    }

    private parseMultiplicative(): Expr {
        let left = this.parseUnary();
        while (["STAR", "SLASH", "PERCENT"].includes(this.peek().type)) {
            const op = this.advance().value as BinaryOp;
            const right = this.parseUnary();
            left = { kind: "binary", op, left, right };
        }
        return left;
    }

    private parseUnary(): Expr {
        if (this.peek().type === "MINUS") {
            this.advance();
            return { kind: "unary", op: "-", operand: this.parseUnary() };
        }
        if (this.peek().type === "PLUS") {
            this.advance();
            return this.parseUnary();
        }
        return this.parsePower();
    }

    private parsePower(): Expr {
        const left = this.parsePrimary();
        if (this.peek().type === "CARET") {
            this.advance();
            // derecha-asociativa, y permite exponente unario (2^-3)
            const right = this.parseUnary();
            return { kind: "binary", op: "^", left, right };
        }
        return left;
    }

    private parsePrimary(): Expr {
        const t = this.peek();
        switch (t.type) {
            case "NUMBER":  this.advance(); return { kind: "number", value: parseFloat(t.value) };
            case "STRING":  this.advance(); return { kind: "string", value: t.value };
            case "TRUE":    this.advance(); return { kind: "boolean", value: true };
            case "FALSE":   this.advance(); return { kind: "boolean", value: false };
            case "NULL":    this.advance(); return { kind: "null" };
            case "IDENT":   this.advance(); return { kind: "identifier", name: t.value };
            case "LPAREN": {
                this.advance();
                const inner = this.parseOr();
                this.expect("RPAREN", "')'");
                return inner;
            }
            default:
                throw new ExprError(
                    `Token inesperado "${t.value || t.type}"`,
                    t.pos
                );
        }
    }
}

export function parse(input: string): Expr {
    return new Parser(tokenize(input)).parse();
}

// ─────────────────────────────────────────────────────────────────────
// 3. EVALUADOR
// ─────────────────────────────────────────────────────────────────────

export type IdentifierResolver = (name: string) => Value;

export function evaluate(ast: Expr, resolveIdentifier: IdentifierResolver): Value {
    switch (ast.kind) {
        case "number":
        case "string":
        case "boolean":
            return ast.value;
        case "null":
            return null;
        case "identifier":
            return resolveIdentifier(ast.name);
        case "unary": {
            const v = evaluate(ast.operand, resolveIdentifier);
            if (ast.op === "-") {
                const n = toNumber(v);
                if (n === null) throw new ExprError(`No se puede negar ${display(v)}`);
                return -n;
            }
            return !truthy(v);
        }
        case "binary": {
            // Cortocircuito
            if (ast.op === "and") {
                const l = evaluate(ast.left, resolveIdentifier);
                return truthy(l) ? evaluate(ast.right, resolveIdentifier) : l;
            }
            if (ast.op === "or") {
                const l = evaluate(ast.left, resolveIdentifier);
                return truthy(l) ? l : evaluate(ast.right, resolveIdentifier);
            }
            const l = evaluate(ast.left, resolveIdentifier);
            const r = evaluate(ast.right, resolveIdentifier);
            return applyBinary(ast.op, l, r);
        }
    }
}

// ─────────────────────────────────────────────────────────────────────
// 4. COERCIONES Y OPERADORES
// ─────────────────────────────────────────────────────────────────────

function truthy(v: Value): boolean {
    if (v === null || v === false || v === "") return false;
    if (typeof v === "number") return !isNaN(v) && v !== 0;
    return true;
}

function toNumber(v: Value): number | null {
    if (typeof v === "number") return isNaN(v) ? null : v;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (v === null) return null;
    if (typeof v === "string") {
        const t = v.trim();
        if (t === "") return null;
        const n = Number(t);
        return isNaN(n) ? null : n;
    }
    return null;
}

function display(v: Value): string {
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NaN";
    return `"${v}"`;
}

export function stringifyValue(v: Value): string {
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") {
        if (!Number.isFinite(v)) return "NaN";
        if (Number.isInteger(v)) return String(v);
        return String(v);
    }
    return v;
}

function looseEquals(l: Value, r: Value): boolean {
    if (l === null || r === null) return l === r;
    if (typeof l === typeof r) return l === r;
    const a = toNumber(l), b = toNumber(r);
    if (a !== null && b !== null) return a === b;
    return false;
}

function compare(l: Value, r: Value): number | null {
    if (typeof l === "string" && typeof r === "string") {
        return l < r ? -1 : l > r ? 1 : 0;
    }
    const a = toNumber(l), b = toNumber(r);
    if (a === null || b === null) return null;
    return a < b ? -1 : a > b ? 1 : 0;
}

function applyBinary(op: BinaryOp, l: Value, r: Value): Value {
    switch (op) {
        case "+": {
            if (typeof l === "string" || typeof r === "string") {
                return stringifyValue(l) + stringifyValue(r);
            }
            const a = toNumber(l), b = toNumber(r);
            if (a === null || b === null) {
                throw new ExprError(`No se puede sumar ${display(l)} + ${display(r)}`);
            }
            return a + b;
        }
        case "-": case "*": case "/": case "%": case "^": {
            const a = toNumber(l), b = toNumber(r);
            if (a === null || b === null) {
                throw new ExprError(`Operador ${op} requiere números, se recibió ${display(l)} ${op} ${display(r)}`);
            }
            switch (op) {
                case "-": return a - b;
                case "*": return a * b;
                case "/":
                    if (b === 0) throw new ExprError("División por cero");
                    return a / b;
                case "%":
                    if (b === 0) throw new ExprError("Módulo por cero");
                    return a % b;
                case "^": return Math.pow(a, b);
            }
            throw new ExprError("unreachable");
        }
        case "=":  return looseEquals(l, r);
        case "!=": return !looseEquals(l, r);
        case "<": case ">": case "<=": case ">=": {
            const c = compare(l, r);
            if (c === null) {
                throw new ExprError(`No se pueden comparar ${display(l)} y ${display(r)}`);
            }
            switch (op) {
                case "<":  return c < 0;
                case ">":  return c > 0;
                case "<=": return c <= 0;
                case ">=": return c >= 0;
            }
            throw new ExprError("unreachable");
        }
        case "in": {
            if (typeof r === "string") {
                return stringifyValue(l).includes(r);
            }
            // Extensión futura: array.includes(l)
            throw new ExprError(`"in" requiere una cadena a la derecha`);
        }
        case "and": case "or":
            throw new ExprError("unreachable"); // manejados en evaluate() con cortocircuito
    }
}

// ─────────────────────────────────────────────────────────────────────
// 5. API PÚBLICA
// ─────────────────────────────────────────────────────────────────────

export function evaluateExpression(input: string, resolveIdentifier: IdentifierResolver): Value {
    const ast = parse(input);
    return evaluate(ast, resolveIdentifier);
}

/** ¿Es esta palabra una palabra reservada del lenguaje? */
export function isReservedWord(word: string): boolean {
    return word in KEYWORDS;
}