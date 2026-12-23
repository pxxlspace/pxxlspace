import { Duplex } from "node:stream";
export declare class YamuxStream extends Duplex {
    readonly id: number;
    private readonly session;
    /** Set so Node's HTTP server can treat the stream like a socket. */
    remoteAddress: string;
    remotePort: number;
    private sendWindow;
    private uncredited;
    private pending;
    private localClosed;
    private remoteClosed;
    constructor(id: number, session: YamuxSession);
    setTimeout(): this;
    setNoDelay(): this;
    setKeepAlive(): this;
    ref(): this;
    unref(): this;
    /** @internal */
    receiveData(data: Buffer): void;
    /** @internal */
    receiveWindow(delta: number): void;
    /** @internal */
    receiveFlags(flags: number): void;
    _read(): void;
    _write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void;
    _final(callback: (error?: Error | null) => void): void;
    _destroy(error: Error | null, callback: (error?: Error | null) => void): void;
    private credit;
    private flush;
    private maybeForget;
}
/** The accepting side of a yamux session over any transport that carries bytes in order. */
export declare class YamuxSession {
    private readonly write;
    private readonly onStream;
    private readonly onClose;
    private buffer;
    private readonly streams;
    private closed;
    constructor(write: (data: Buffer) => void, onStream: (stream: YamuxStream) => void, onClose?: () => void);
    get streamCount(): number;
    /** Feed bytes received from the transport. */
    receive(chunk: Buffer): void;
    /** @internal */
    send(frame: Buffer): void;
    /** @internal */
    forget(id: number): void;
    close(): void;
    private handle;
}
//# sourceMappingURL=yamux.d.ts.map