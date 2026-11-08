import type { HostToPlugin, PluginToHost } from "./protocol.ts";

const MSG_JSON = 0x00;
const MSG_FRAME = 0x01;
const MSG_PING = 0x02;
const MSG_PONG = 0x03;

export interface BinaryFrame {
    reqId: number;
    width: number;
    height: number;
    format: 0 | 1,
    data: Uint8Array;
}

export type IncomingMessage =
    | { kind: "json"; payload: HostToPlugin | PluginToHost }
    | { kind: "frame"; payload: BinaryFrame }
    | { kind: "ping"; payload: number }
    | { kind: "pong"; payload: number };

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
}

export class FramedConnection {
    private reader: ReadableStreamDefaultReader<Uint8Array>;
    private writer: WritableStreamDefaultWriter<Uint8Array>;
    private buffer: Uint8Array = new Uint8Array(0);
    private closed = false;

    constructor(private conn: Deno.Conn) {
        this.reader = conn.readable.getReader();
        this.writer = conn.writable.getWriter();
    }

    async sendJson(msg: HostToPlugin | PluginToHost): Promise<void> {
        const payload = new TextEncoder().encode(JSON.stringify(msg));
        const header = new Uint8Array(5);
        header[0] = MSG_JSON;
        new DataView(header.buffer).setUint32(1, payload.length, false);
        await this.writer.write(concat(header, payload));
    }

    async sendFrame(f: BinaryFrame): Promise<void> {
        const isEncoded = f.format === 1;
        const headerLen = isEncoded ? 18 : 14;
        const header = new Uint8Array(headerLen);
        header[0] = MSG_FRAME;
        const dv = new DataView(header.buffer);
        dv.setUint32(1, f.reqId, false);
        dv.setUint32(5, f.width, false);
        dv.setUint32(9, f.height, false);
        header[13] = f.format;
        if (isEncoded) {
            dv.setUint32(14, f.data.length, false);
        }
        await this.writer.write(concat(header, f.data));
    }

    async sendPing(ts: number): Promise<void> {
        const b = new Uint8Array(9);
        b[0] = MSG_PING;
        new DataView(b.buffer).setBigUint64(1, BigInt(ts), false);
        await this.writer.write(b);
    }

    async sendPong(ts: number): Promise<void> {
        const b = new Uint8Array(9);
        b[0] = MSG_PONG;
        new DataView(b.buffer).setBigUint64(1, BigInt(ts), false);
        await this.writer.write(b);
    }

    async *messages(): AsyncGenerator<IncomingMessage> {
        while (!this.closed) {
            const msg = this.tryParse();
            if (msg) { yield msg; continue; }
            const { value, done } = await this.reader.read();
            if (done) { this.closed = true; return; }
            this.buffer = concat(this.buffer, value);
        }
    }

    private tryParse(): IncomingMessage | null {
        if (this.buffer.length < 1) return null;
        const type = this.buffer[0];

        if (type === MSG_JSON) {
            if (this.buffer.length < 5) return null;
            const dv = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.length);
            const len = dv.getUint32(1, false);
            if (this.buffer.length < 5 + len) return null;
            const json = new TextDecoder().decode(this.buffer.subarray(5, 5 + len));
            this.buffer = this.buffer.subarray(5 + len);
            return { kind: "json", payload: JSON.parse(json) };
        }

        if (type === MSG_FRAME) {
            if (this.buffer.length < 14) return null;
            const dv = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.length);
            const reqId = dv.getUint32(1, false);
            const w = dv.getUint32(5, false);
            const h = dv.getUint32(9, false);
            const format = this.buffer[13] as 0 | 1;

            let dataLen: number;
            let headerLen: number;
            if (format === 0) {
                dataLen = w * h * 4;
                headerLen = 14;
            } else if (format === 1) {
                if (this.buffer.length < 18) return null;
                dataLen = dv.getUint32(14, false);
                headerLen = 18;
            } else {
                throw new Error(`Unknown frame format: ${format}`);
            }

            if (this.buffer.length < headerLen + dataLen) return null;
            const data = this.buffer.slice(headerLen, headerLen + dataLen);
            this.buffer = this.buffer.subarray(headerLen + dataLen);
            return { kind: "frame", payload: { reqId, width: w, height: h, format, data } };
        }

        if (type === MSG_PING || type === MSG_PONG) {
            if (this.buffer.length < 9) return null;
            const dv = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.length);
            const ts = Number(dv.getBigUint64(1, false));
            this.buffer = this.buffer.subarray(9);
            return { kind: type === MSG_PING ? "ping" : "pong", payload: ts };
        }

        throw new Error(`Unknown message type: ${type}`);
    }

    close(): void {
        this.closed = true;
        try { this.reader.releaseLock(); } catch { /** */ }
        try { this.writer.releaseLock(); } catch { /** */ }
        try { this.conn.close(); } catch { /** */ }
    }
}