import type { PxxlClient } from "./index.js";
/** What a server action does on the machine. */
export type ServerAction = "restart" | "stop" | "start" | "logs" | "prune" | "update";
/**
 * Bring-your-own servers: link a machine you run to Pxxl, watch it, run
 * actions and operations on it, and see the apps placed there.
 * Pass `teamId` to work in a spaceship; a spaceship API key is always pinned to its own.
 */
export declare class PxxlServers {
    private readonly client;
    private readonly defaultTeamId?;
    constructor(client: PxxlClient, defaultTeamId?: string | undefined);
    private path;
    /** Your servers, with plan allowance. */
    list(input?: {
        teamId?: string;
    }): Promise<Record<string, any>>;
    /** Start linking a server: returns the install command to run on it. */
    create(input: {
        name: string;
        teamId?: string;
    }): Promise<Record<string, any>>;
    get(id: string): Promise<Record<string, any>>;
    rename(id: string, name: string): Promise<Record<string, any>>;
    /** Unlink and forget a server. Apps on it stop being managed by Pxxl. */
    delete(id: string): Promise<Record<string, any>>;
    projects(id: string): Promise<Record<string, any>>;
    health(id: string): Promise<Record<string, any>>;
    metrics(id: string): Promise<Record<string, any>>;
    events(id: string): Promise<Record<string, any>>;
    alerts(id: string): Promise<Record<string, any>>;
    settings(id: string): Promise<Record<string, any>>;
    updateSettings(id: string, settings: Record<string, unknown>): Promise<Record<string, any>>;
    /** A new one-time install command (for example after reinstalling the machine). */
    linkToken(id: string): Promise<Record<string, any>>;
    /** Queue an action on the server or on one app (`app` is a container or project name). */
    action(id: string, action: ServerAction, input?: {
        app?: string;
    }): Promise<Record<string, any>>;
    actionStatus(id: string, actionId: string): Promise<Record<string, any>>;
    /** Run an action and wait until the server reports back. */
    runAction(id: string, action: ServerAction, input?: {
        app?: string;
        timeoutMs?: number;
        onUpdate?: (status: Record<string, any>) => void;
    }): Promise<Record<string, any>>;
    /** The operations a server supports (disk usage, docker ps, journal, …). */
    ops(): Promise<Record<string, any>>;
    /** Run an operation. Read operations only look; change operations need `change: true`. */
    runOp(id: string, op: string, input?: {
        app?: string;
        lines?: number;
        change?: boolean;
        wait?: boolean;
    }): Promise<Record<string, any>>;
}
//# sourceMappingURL=servers.d.ts.map