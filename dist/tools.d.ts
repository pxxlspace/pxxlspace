import type { PxxlClient } from "./index.js";
import { TunnelConnection, type TunnelOptions } from "./tunnel.js";
export { TunnelConnection, TunnelFatalError, parseTunnelTarget } from "./tunnel.js";
export type { TunnelHello, TunnelOptions, TunnelRequestEvent, TunnelStatus } from "./tunnel.js";
export type ToolLimits = {
    tier: "free" | "plus" | "pro" | "enterprise";
    planName: string;
    tunnels: number;
    tunnelMaxBodyBytes: number;
    webhookEndpoints: number;
    webhookStoredRequests: number;
    webhookRetentionHours: number;
    webhookMaxBodyBytes: number;
    webhookForwarding: boolean;
};
export type Tunnel = {
    id: string;
    name: string;
    slug: string;
    publicUrl: string;
    online: boolean;
    tokenPrefix: string;
    targetHint: string;
    requestsTotal: number;
    bytesIn: number;
    bytesOut: number;
    lastConnectedAt?: string;
    lastRequestAt?: string;
    createdAt: string;
};
export type TunnelSecret = {
    tunnel: Tunnel;
    token: string;
    commands: {
        install: string;
        connect: string;
    };
};
export type WebhookEndpoint = {
    id: string;
    name: string;
    url: string;
    forwardUrl: string;
    forwardHeaders: Record<string, string>;
    responseStatus: number;
    paused: boolean;
    requestsTotal: number;
    lastRequestAt?: string;
    createdAt: string;
};
export type WebhookEndpointInput = Partial<Pick<WebhookEndpoint, "name" | "forwardUrl" | "forwardHeaders" | "responseStatus" | "paused">>;
export type WebhookDelivery = {
    url: string;
    method: string;
    status: number;
    durationMs: number;
    error?: string;
    headers?: Record<string, string>;
    body?: string;
    truncated?: boolean;
    at: string;
};
export type WebhookRequest = {
    id: string;
    endpointId: string;
    method: string;
    path: string;
    query: string;
    headers: Record<string, string[]>;
    bodySize: number;
    contentType: string;
    sourceIp: string;
    receivedAt: string;
    expiresAt: string;
    forwardStatus: number;
    forwardError?: string;
    forwardMs: number;
    replayCount: number;
    lastReplay?: WebhookDelivery;
    body?: string;
    bodyEncoding?: "utf8" | "base64";
};
/** What happened when `listen` forwarded a request to your machine. */
export type WebhookLocalDelivery = {
    url: string;
    status: number;
    durationMs: number;
    error?: string;
};
export type WebhookListenEvent = {
    request: WebhookRequest;
    delivery?: WebhookLocalDelivery;
};
export type WebhookListenOptions = {
    /** Send each new request here as it arrives, e.g. http://localhost:3000/webhooks. The request's own path is appended. */
    forward?: string;
    /** Keep the endpoint's path out of the forwarded URL (send everything to `forward` exactly). */
    exactPath?: boolean;
    /** Extra headers on each forwarded request. */
    headers?: Record<string, string>;
    /** Also deliver requests that arrived before listening started (default false). */
    includeExisting?: boolean;
    intervalMs?: number;
    signal?: AbortSignal;
    onRequest?: (event: WebhookListenEvent) => void;
    onError?: (error: Error) => void;
};
export declare class PxxlTools {
    private readonly client;
    constructor(client: PxxlClient);
    /** What the plan includes for tunnels and webhooks, and how much is in use. */
    limits(): Promise<{
        limits: ToolLimits;
        usage: {
            tunnels: number;
            webhookEndpoints: number;
            webhookRequests: number;
        };
        tiers: ToolLimits[];
    }>;
    /** Request a URL from Pxxl and see redirects, timings, headers and TLS. */
    httpCheck(input: {
        url: string;
        method?: string;
        headers?: Record<string, string>;
        body?: string;
    }): Promise<Record<string, unknown>>;
    /** DNS records and the TLS certificate for a hostname, as Pxxl sees them. */
    domainCheck(host: string): Promise<Record<string, unknown>>;
}
export declare class PxxlTunnels {
    private readonly client;
    constructor(client: PxxlClient);
    list(): Promise<{
        tunnels: Tunnel[];
        limits: ToolLimits;
    }>;
    /** A tunnel by id, slug or name. */
    get(idOrName: string): Promise<Tunnel>;
    create(input: {
        name: string;
        target?: string | number;
    }): Promise<TunnelSecret>;
    /** A new token for pxxl-tunnel; the old one stops working and its client disconnects. */
    rotate(idOrName: string): Promise<TunnelSecret>;
    delete(idOrName: string): Promise<Tunnel>;
    /** Connect an existing tunnel to a local service with your API key. */
    connect(idOrName: string, options: TunnelOptions): Promise<TunnelConnection>;
    /**
     * Share a local service: reuses the tunnel with this name (default
     * "<this machine>-<port>"), or creates it, then connects.
     */
    expose(target: string | number, options?: Omit<TunnelOptions, "target"> & {
        name?: string;
    }): Promise<{
        tunnel: Tunnel;
        connection: TunnelConnection;
    }>;
    private open;
}
export declare class PxxlWebhooks {
    private readonly client;
    constructor(client: PxxlClient);
    list(): Promise<{
        endpoints: WebhookEndpoint[];
        limits: ToolLimits;
    }>;
    /** An endpoint by id or name. */
    get(idOrName: string): Promise<WebhookEndpoint>;
    create(input: WebhookEndpointInput & {
        name: string;
    }): Promise<WebhookEndpoint>;
    update(idOrName: string, input: WebhookEndpointInput): Promise<WebhookEndpoint>;
    pause(idOrName: string): Promise<WebhookEndpoint>;
    resume(idOrName: string): Promise<WebhookEndpoint>;
    delete(idOrName: string): Promise<WebhookEndpoint>;
    /** The newest requests first. */
    requests(idOrName: string, input?: {
        limit?: number;
    }): Promise<WebhookRequest[]>;
    /** One request with its body. */
    request(idOrName: string, requestId: string): Promise<WebhookRequest>;
    /** Send a stored request again from Pxxl, to its forward URL or another public URL. */
    replay(idOrName: string, requestId: string, input?: {
        url?: string;
        method?: string;
        headers?: Record<string, string>;
    }): Promise<WebhookDelivery>;
    clear(idOrName: string): Promise<void>;
    /**
     * Watch an endpoint and, with `forward`, send each new request to a URL on
     * your machine from here (so localhost works, unlike a replay from Pxxl).
     */
    listen(idOrName: string, options?: WebhookListenOptions): Promise<{
        endpoint: WebhookEndpoint;
        stop: () => void;
        closed: Promise<void>;
    }>;
}
//# sourceMappingURL=tools.d.ts.map