import { EventEmitter } from "node:events";
export type TunnelStatus = "connecting" | "online" | "reconnecting" | "closed";
export interface TunnelRequestEvent {
    method: string;
    path: string;
    status: number;
    durationMs: number;
    bytes: number;
    websocket?: boolean;
    error?: string;
}
export interface TunnelOptions {
    /** The local service: a port (3000) or a URL (http://localhost:8080, https://app.test). */
    target: string | number;
    /** Ask visitors for this username and password before anything reaches your app. */
    basicAuth?: string | {
        username: string;
        password: string;
    };
    /** Headers added to every request sent to your app. */
    requestHeaders?: Record<string, string>;
    /** Headers added to every response sent back to visitors. */
    responseHeaders?: Record<string, string>;
    /** The Host header your app sees: "rewrite" (the target's host, the default), "preserve" (the public host) or a value. */
    hostHeader?: "rewrite" | "preserve" | string;
    /** Accept self-signed certificates on an https target (default true: the target is your own machine). */
    allowInsecureTarget?: boolean;
    /** Reconnect when the connection drops (default true). */
    reconnect?: boolean;
    /** Stop the tunnel when this signal aborts. */
    signal?: AbortSignal;
}
export interface TunnelConnectionInit extends TunnelOptions {
    url: string;
    headers: Record<string, string>;
    userAgent: string;
}
export interface TunnelHello {
    publicUrl: string;
    name: string;
    tunnelId?: string;
    slug?: string;
    maxBodyBytes?: number;
    websockets?: boolean;
}
/** Thrown when connecting cannot succeed by retrying (bad key, missing tunnel, plan limit). */
export declare class TunnelFatalError extends Error {
    readonly status: number;
    constructor(message: string, status: number);
}
/** Parse a port or URL into the local target. */
export declare function parseTunnelTarget(raw: string | number): URL;
/**
 * A live tunnel. Events: "status" (TunnelStatus), "online" (TunnelHello),
 * "request" (TunnelRequestEvent), "error" (Error, only when it stops for good).
 */
export declare class TunnelConnection extends EventEmitter {
    private readonly init;
    status: TunnelStatus;
    publicUrl: string;
    hello?: TunnelHello;
    readonly target: URL;
    readonly closed: Promise<void>;
    private socket?;
    private session?;
    private stopped;
    private resolveClosed;
    private readonly http;
    private readonly auth?;
    private heartbeat?;
    constructor(init: TunnelConnectionInit);
    /** Resolves with the public URL once connected; rejects if it stops for good first. */
    ready(): Promise<string>;
    close(): void;
    private setStatus;
    private run;
    private connectOnce;
    private serve;
    private authorized;
    private targetHeaders;
    private targetPath;
    private handleRequest;
    private handleUpgrade;
}
//# sourceMappingURL=tunnel.d.ts.map