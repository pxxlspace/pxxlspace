import { type PxxlClient } from "./index.js";
/**
 * Sandboxes: isolated Linux workspaces you create, run commands in and throw
 * away. Billed per second from your USD wallet while running, $0 while paused.
 * Paid plans only (Plus and up). Use an API key scoped to `all` or `sandbox`.
 *
 *   const sandbox = await pxxl.sandboxes.create({ template: "node", size: "small", labels: { team: "payments" } });
 *   await sandbox.waitUntilReady();
 *   const { exitCode, output } = await sandbox.exec("node --version");
 *   const snapshot = await sandbox.snapshot({ name: "deps-installed" });
 *   const copy = await pxxl.sandboxes.create({ snapshotId: snapshot.id });
 *   await sandbox.stop();
 */
export type SandboxStatus = "creating" | "running" | "paused" | "paused_idle" | "paused_low_balance" | "failed" | "stopped" | "paused_insufficient_points" | (string & {});
/**
 * base (Debian 13, the default), node, python, go, rust or bun. Aliases:
 * nodejs, js and typescript mean node; py means python; golang means go.
 */
export type SandboxTemplate = "base" | "node" | "python" | "go" | "rust" | "bun" | (string & {});
/** Labels: up to 20 `key: value` pairs. Keys match ^[a-z0-9][a-z0-9_.-]{0,62}$; values are one line, up to 256 characters. */
export type SandboxLabels = Record<string, string>;
/** A label filter for list(): every pair must match. `true` matches any value of that key. */
export type SandboxLabelFilter = Record<string, string | true>;
export type SandboxSignal = "TERM" | "KILL" | "INT" | "HUP";
export type SandboxSize = "micro" | "small" | "medium" | "large" | (string & {});
/**
 * Outbound network policy. allow-all: the public internet (the default).
 * deny-all: no outbound connections, DNS refused. allowlist: only the
 * domains and public IPv4 addresses/CIDRs in `allow`.
 */
export type SandboxEgressMode = "allow-all" | "deny-all" | "allowlist";
/** A sandbox's egress (outbound network) policy, as the API returns it. */
export interface SandboxEgress {
    mode: SandboxEgressMode;
    /**
     * Up to 64 entries: `github.com` (exact), `*.npmjs.org` (any subdomain),
     * or a public IPv4 address/CIDR like `140.82.112.0/20`.
     */
    allow: string[];
}
/**
 * A policy to set. `mode` may be left out when `allow` has entries (that
 * means allowlist); `{ mode: "allow-all" }` and `{ mode: "deny-all" }` need no list.
 */
export type EgressPolicy = {
    mode?: SandboxEgressMode;
    allow?: string[];
};
/** What setNetwork() returns. `egressApplied: false` means it applies at the next start. */
export interface SandboxNetworkResult {
    sandbox: SandboxInfo;
    egressApplied: boolean;
    /** Set when the change waits for the next start. */
    message?: string;
}
export interface SandboxInfo {
    id: string;
    name: string;
    template: SandboxTemplate;
    status: SandboxStatus;
    /** The public hostname of the app listening on $PORT (3000) inside the sandbox. */
    domain?: string;
    /** https://<domain>: public, anyone with the URL can open it. */
    previewUrl?: string;
    cpus: number;
    memoryMb: number;
    volumeLimitMb?: number;
    diskGb?: number;
    size?: SandboxSize;
    hourlyUsd: number;
    /** Minutes of inactivity before the sandbox pauses itself; 0 = never. */
    autoStopMinutes: number;
    billedUsd?: number;
    unbilledUsd?: number;
    startedAt?: string | null;
    stoppedAt?: string | null;
    lastActivityAt?: string | null;
    createdAt?: string;
    labels?: SandboxLabels;
    /** Outbound network policy. */
    egress?: SandboxEgress;
    [key: string]: unknown;
}
export interface CreateSandboxOptions {
    name?: string;
    /** base (Debian 13, the default), node, python, go, rust or bun. */
    template?: SandboxTemplate;
    /** micro (1 vCPU, 1 GB), small (2, 4 GB), medium (4, 8 GB) or large (8, 16 GB). */
    size?: SandboxSize;
    /** Custom vCPUs instead of a size. */
    cpus?: number;
    /** Custom memory in MB instead of a size. */
    memoryMb?: number;
    /** 2, 5 or 10 GB (default 5; up to 10 included in the price). */
    diskGb?: number;
    /** "public" (default): anyone with the preview URL. "private": only links from previewLink(). */
    previewAccess?: "public" | "private";
    /** 0-1440; default 60; 0 = never pause on idle. */
    autoStopMinutes?: number;
    env?: Record<string, string>;
    /** Clone a GitHub repository ("owner/repo") into /workspace. */
    sourceRepository?: string;
    /** Up to 20 `key: value` labels to find the sandbox by later. */
    labels?: SandboxLabels;
    /** Outbound network policy; omitted means allow-all. `{ allow: [...] }` is an allowlist. */
    egress?: EgressPolicy;
    /**
     * Start from a snapshot: its home directory and /workspace come back. The
     * template comes from the snapshot, so leave `template` out.
     */
    snapshotId?: string;
    teamId?: string;
}
export type SandboxSnapshotStatus = "creating" | "ready" | "failed" | (string & {});
/**
 * A saved copy of a sandbox's home directory (global installs, dotfiles) and
 * /workspace. Memory and running processes are not kept. Saving takes about
 * 5-15 seconds.
 */
export interface SandboxSnapshot {
    id: string;
    name: string;
    template: SandboxTemplate;
    /** The template's runtime version when the snapshot was taken. */
    version?: string;
    status: SandboxSnapshotStatus;
    /** Why saving failed, when `status` is "failed". */
    error?: string | null;
    sizeBytes?: number;
    sizeMb?: number;
    sourceSandboxId?: string;
    cpus?: number;
    memoryMb?: number;
    volumeLimitMb?: number;
    createdAt?: string;
    updatedAt?: string;
    [key: string]: unknown;
}
export interface SnapshotWaitOptions {
    /** Give up after this long (default 5 min). */
    timeoutMs?: number;
    /** Poll every this many ms (default 2000). */
    intervalMs?: number;
}
export interface CreateSnapshotOptions extends SnapshotWaitOptions {
    name?: string;
    /** Poll until the snapshot is ready (default true). `false` returns it while still `creating`. */
    wait?: boolean;
}
export interface UpdateSandboxOptions {
    name?: string;
    autoStopMinutes?: number;
    previewAccess?: "public" | "private";
    /** Replaces all labels; `{}` clears them. */
    labels?: SandboxLabels;
    /** Replaces the outbound network policy. Use setNetwork() to learn whether it applied right away. */
    egress?: EgressPolicy;
}
/** One process inside the sandbox, from `ps`. */
export interface SandboxProcess {
    pid: number;
    ppid: number;
    elapsedSeconds: number;
    cpuPercent: number;
    memoryKb: number;
    command: string;
}
export interface SandboxExecOptions {
    /** Directory to run in (default /workspace). */
    workdir?: string;
    /** At most 300. */
    timeoutSeconds?: number;
    /** Stream output as it is produced (NDJSON). Called once per output chunk. */
    onOutput?: (chunk: string) => void;
    /** Start detached (a dev server, a watcher) and return at once with its pid and log file. */
    background?: boolean;
    signal?: AbortSignal;
}
export interface SandboxExecResult {
    /** Set for background commands: the process and where its output goes. */
    background?: boolean;
    pid?: number;
    logFile?: string;
    exitCode: number;
    output: string;
    timedOut: boolean;
    truncated?: boolean;
    durationMs?: number;
}
export interface SandboxFileEntry {
    path: string;
    name: string;
    type: "file" | "directory" | (string & {});
    size?: number;
    depth?: number;
}
export interface SandboxFile {
    path: string;
    /** Text, or base64 when `encoding` is "base64". */
    content: string;
    encoding?: "base64" | (string & {});
    [key: string]: unknown;
}
export interface SandboxTemplateInfo {
    id: SandboxTemplate;
    label: string;
    description?: string;
    /** The runtime version in the image (e.g. "26.13.1" for node). */
    version?: string;
}
export interface SandboxPricingSize {
    id: SandboxSize;
    label: string;
    cpus: number;
    memoryMb: number;
    hourlyUsd: number;
}
export interface SandboxPlanLimits {
    maxRunning: number;
    maxTotal: number;
    maxCpus: number;
    maxMemoryMb: number;
}
export interface SandboxPricing {
    currency: string;
    vcpuHourUsd: number;
    gbHourUsd: number;
    diskIncludedGb: number;
    diskOptionsGb: number[];
    minimumBalanceUsd: number;
    billing: "per_second" | (string & {});
    sizes: SandboxPricingSize[];
    templates: SandboxTemplateInfo[];
    plans: Record<string, SandboxPlanLimits>;
}
export interface SandboxAccountUsage {
    monthToDateUsd: number;
    runningCount: number;
    hourlyBurnUsd: number;
}
export interface SandboxUsage {
    hourlyUsd: number;
    billedUsd: number;
    unbilledUsd: number;
    ledger: Array<{
        startedAt: string;
        endedAt?: string | null;
        seconds: number;
        amountUsd: number;
    }>;
}
export interface SandboxLogs {
    events: Array<Record<string, unknown>>;
    logs: string;
}
export interface SandboxTerminalTicket {
    wsUrl: string;
    ticket?: string;
    expiresIn?: number;
    sessionId?: string;
    [key: string]: unknown;
}
/** waitUntilReady() saw the sandbox fail, or gave up waiting. */
export type SandboxHint = {
    kind: "idle" | "runway" | string;
    sandboxId?: string;
    message: string;
    action?: "stop" | "top_up" | string;
};
export type SandboxSummary = {
    total: number;
    running: number;
    paused: number;
    hourlyBurnUsd: number;
    unbilledUsd: number;
    monthToDateUsd: number;
    vcpuHoursMonth: number;
    gbHoursMonth: number;
    storageGb: number;
    walletUsd: number;
    runwayHours: number | null;
    daily: {
        date: string;
        spendUsd: number;
    }[];
    recent: SandboxInfo[];
    hints: SandboxHint[];
};
export type SandboxAnalytics = {
    success?: boolean;
    sandboxId: string;
    domain: string;
    timeframe: string;
    data: Record<string, unknown>;
};
/** A snapshot failed to save, or waiting for it gave up. */
export declare class SandboxSnapshotError extends Error {
    readonly snapshot: SandboxSnapshot;
    constructor(message: string, snapshot: SandboxSnapshot);
}
export declare class SandboxError extends Error {
    readonly sandbox: SandboxInfo;
    constructor(message: string, sandbox: SandboxInfo);
}
type Bytes = Uint8Array;
/** @internal */
export declare function bytesToBase64(bytes: Bytes): string;
/** @internal A Buffer in Node, a Uint8Array elsewhere. */
export declare function base64ToBytes(value: string): Bytes;
/** True for every paused state, including the legacy names. */
export declare function isSandboxPaused(status: string | undefined): boolean;
/** The low-level sandbox API. `pxxl.sandboxes.create()` and `get()` return a `Sandbox` handle. */
export declare class PxxlSandboxes {
    private readonly client;
    private readonly defaultTeamId?;
    /** Saved sandboxes to start new ones from. */
    readonly snapshots: PxxlSandboxSnapshots;
    constructor(client: PxxlClient, defaultTeamId?: string | undefined);
    /** @internal */
    path(suffix?: string, teamId?: string | undefined): string;
    private call;
    /** Create a sandbox. It starts as `creating`; `await sandbox.waitUntilReady()` for `running`. */
    create(options?: CreateSandboxOptions): Promise<Sandbox>;
    /**
     * Your sandboxes, month-to-date spend and the current rates. `labels`
     * keeps only sandboxes with every given label (`true` matches any value).
     */
    list(input?: {
        teamId?: string;
        labels?: SandboxLabelFilter;
    }): Promise<{
        sandboxes: Sandbox[];
        usage: SandboxAccountUsage;
        pricing?: SandboxPricing;
    }>;
    /** A handle to an existing sandbox. */
    get(id: string, input?: {
        teamId?: string;
    }): Promise<Sandbox>;
    connect(id: string, input?: {
        teamId?: string;
    }): Promise<Sandbox>;
    /** Rates, sizes, templates and plan limits. Public: no API key needed. */
    pricing(): Promise<SandboxPricing>;
    /** The templates with their runtime versions. Public: no API key needed. */
    templates(): Promise<SandboxTemplateInfo[]>;
    /**
     * The account at a glance: running and paused counts, $/hour now, spend,
     * vCPU-hours and GB-hours this month, reserved storage, wallet runway and
     * hints (idle sandboxes worth stopping, a wallet about to run out).
     */
    summary(input?: {
        teamId?: string;
    }): Promise<SandboxSummary>;
    /** The sandbox's current JSON. */
    info(id: string, teamId?: string | undefined): Promise<SandboxInfo>;
    /** The URL to open the preview. For a private preview it carries a 12-hour token. */
    previewLink(id: string, teamId?: string | undefined): Promise<{
        url: string;
        access: "public" | "private";
        expiresAt?: string;
    }>;
    /** Change the name, auto-stop, preview access or labels (`labels` replaces them all). */
    update(id: string, input: UpdateSandboxOptions, teamId?: string | undefined): Promise<SandboxInfo>;
    /**
     * Change the outbound network policy. New connections follow it at once;
     * open ones are not cut. `egressApplied: false` (with a `message`) means it
     * applies at the next start. 400 for invalid entries, 409 when the server
     * cannot enforce policies.
     */
    setNetwork(id: string, egress: EgressPolicy, teamId?: string | undefined): Promise<SandboxNetworkResult>;
    start(id: string, teamId?: string | undefined): Promise<SandboxInfo | undefined>;
    stop(id: string, teamId?: string | undefined): Promise<SandboxInfo | undefined>;
    delete(id: string, teamId?: string | undefined): Promise<Record<string, unknown>>;
    logs(id: string, teamId?: string | undefined): Promise<SandboxLogs>;
    usage(id: string, teamId?: string | undefined): Promise<SandboxUsage>;
    /** Preview URL traffic (requests, visitors, bandwidth) for 24h, 7d or 30d. */
    analytics(id: string, timeframe?: "24h" | "7d" | "30d", teamId?: string | undefined): Promise<SandboxAnalytics>;
    /** A short-lived WebSocket URL for an interactive shell (only when terminals are enabled). */
    terminalTicket(id: string, teamId?: string | undefined): Promise<SandboxTerminalTicket>;
    listFiles(id: string, path?: string, teamId?: string | undefined): Promise<SandboxFileEntry[]>;
    /** A file. With `{ encoding: "base64" }` the content comes back base64-encoded (binary-safe). */
    readFile(id: string, path: string, options?: {
        encoding?: "base64";
    }, teamId?: string | undefined): Promise<SandboxFile>;
    /** Write a file (up to 2 MB). A string is written as text; bytes go base64-encoded. Parent directories are created. */
    writeFile(id: string, path: string, content: string | Uint8Array, teamId?: string | undefined): Promise<Record<string, unknown>>;
    /** Processes running in the sandbox. */
    processes(id: string, teamId?: string | undefined): Promise<SandboxProcess[]>;
    /** Signal a process (TERM by default). A 404 means no such process. */
    kill(id: string, pid: number, signal?: SandboxSignal, teamId?: string | undefined): Promise<{
        pid: number;
        signal: string;
    }>;
    /**
     * Run a shell command. With `onOutput`, output streams as it is produced
     * (NDJSON); without it the call returns once the command ends.
     */
    exec(id: string, command: string, options?: SandboxExecOptions, teamId?: string | undefined): Promise<SandboxExecResult>;
}
/**
 * Snapshots: `pxxl.sandboxes.snapshots`. Take one with `sandbox.snapshot()`,
 * start from one with `pxxl.sandboxes.create({ snapshotId })`. Plus keeps 5,
 * Pro 25, Enterprise 100.
 */
export declare class PxxlSandboxSnapshots {
    private readonly client;
    private readonly sandboxes;
    private readonly defaultTeamId?;
    constructor(client: PxxlClient, sandboxes: PxxlSandboxes, defaultTeamId?: string | undefined);
    private call;
    /** Your snapshots, newest first; `sandboxId` keeps those taken from one sandbox. */
    list(input?: {
        sandboxId?: string;
        teamId?: string;
    }): Promise<SandboxSnapshot[]>;
    get(id: string, input?: {
        teamId?: string;
    }): Promise<SandboxSnapshot>;
    /**
     * Delete a snapshot. 409 while sandboxes still use it (the error's
     * `details.sandboxIds` lists them) or while it is still saving.
     */
    delete(id: string, input?: {
        teamId?: string;
    }): Promise<Record<string, unknown>>;
    /**
     * Snapshot a running sandbox (409 when it is not running, 403 over the plan's
     * limit). Waits until the snapshot is ready unless `wait: false`; throws
     * SandboxSnapshotError if saving fails.
     */
    create(sandboxId: string, options?: CreateSnapshotOptions & {
        teamId?: string;
    }): Promise<SandboxSnapshot>;
    /** Poll until the snapshot is ready. Throws SandboxSnapshotError when it fails or `timeoutMs` passes (default 5 min). */
    waitUntilReady(snapshot: SandboxSnapshot | string, options?: SnapshotWaitOptions & {
        teamId?: string;
    }): Promise<SandboxSnapshot>;
}
/** One sandbox. Fields reflect the last fetch; call `refresh()` for fresh ones. */
export declare class Sandbox {
    private readonly api;
    readonly teamId?: string | undefined;
    private data;
    constructor(api: PxxlSandboxes, info: SandboxInfo, teamId?: string | undefined);
    get info(): SandboxInfo;
    get id(): string;
    get name(): string;
    get status(): SandboxStatus;
    get template(): SandboxTemplate;
    get labels(): SandboxLabels;
    /** The outbound network policy (allow-all when the API did not say). */
    get egress(): SandboxEgress;
    get domain(): string | undefined;
    /** The public URL of the app on $PORT (3000) inside the sandbox. */
    get previewUrl(): string | undefined;
    get hourlyUsd(): number;
    get isRunning(): boolean;
    get isPaused(): boolean;
    /** The preview URL, fetching the sandbox once if it is not known yet. */
    getPreviewUrl(): Promise<string | undefined>;
    /** Fetch the latest status and fields. */
    refresh(): Promise<this>;
    /** Poll until the sandbox is running. Throws SandboxError if it fails or `timeoutMs` passes (default 3 min). */
    waitUntilReady(options?: {
        timeoutMs?: number;
        intervalMs?: number;
    }): Promise<this>;
    exec(command: string, options?: SandboxExecOptions): Promise<SandboxExecResult>;
    readonly files: {
        /** The text content of a file; with `{ binary: true }` its bytes (a Buffer in Node). */
        read(path: string): Promise<string>;
        read(path: string, options: {
            binary: true;
        }): Promise<Uint8Array>;
        read(path: string, options?: {
            binary?: boolean;
        }): Promise<string | Uint8Array>;
        /** The file with its metadata. */
        get(path: string, options?: {
            encoding?: "base64";
        }): Promise<SandboxFile>;
        /** Write a file (up to 2 MB): a string as text, a Uint8Array or Buffer as bytes. */
        write(path: string, content: string | Uint8Array): Promise<Record<string, unknown>>;
        /** Files under `path` (default /workspace). */
        list(path?: string): Promise<SandboxFileEntry[]>;
    };
    /** Start or resume. Needs a wallet balance of at least $0.25. */
    start(): Promise<this>;
    resume(): Promise<this>;
    /** Pause. /workspace is kept and billing stops. */
    stop(): Promise<this>;
    pause(): Promise<this>;
    /** Delete the sandbox and its /workspace. Cannot be undone. */
    delete(): Promise<Record<string, unknown>>;
    /** A link that opens the preview (with a 12-hour token when the preview is private). */
    previewLink(): Promise<{
        url: string;
        access: "public" | "private";
        expiresAt?: string;
    }>;
    /** Make the preview URL public or private. */
    setPreviewAccess(access: "public" | "private"): Promise<this>;
    update(input: UpdateSandboxOptions): Promise<this>;
    /** Pause after this many idle minutes (0-1440; 0 = never). */
    setAutoStop(minutes: number): Promise<this>;
    /** Replace the labels (`{}` clears them). */
    setLabels(labels: SandboxLabels): Promise<this>;
    /**
     * Change the outbound network policy: `{ mode: "deny-all" }`,
     * `{ allow: ["github.com", "*.npmjs.org"] }` or `{ mode: "allow-all" }`.
     * `egressApplied: false` means it applies at the next start.
     */
    setNetwork(policy: EgressPolicy): Promise<SandboxNetworkResult>;
    /**
     * Save the home directory and /workspace as a snapshot (the sandbox must be
     * running). Waits until it is ready unless `wait: false`; throws
     * SandboxSnapshotError if saving fails. Start from it with
     * `pxxl.sandboxes.create({ snapshotId })`.
     */
    snapshot(options?: CreateSnapshotOptions): Promise<SandboxSnapshot>;
    /** Snapshots taken from this sandbox. */
    snapshots(): Promise<SandboxSnapshot[]>;
    /** Processes running in the sandbox (pid, ppid, elapsed seconds, CPU %, memory, command). */
    processes(): Promise<SandboxProcess[]>;
    /** Signal a process (TERM by default; KILL, INT or HUP). */
    kill(pid: number, signal?: SandboxSignal): Promise<{
        pid: number;
        signal: string;
    }>;
    usage(): Promise<SandboxUsage>;
    analytics(timeframe?: "24h" | "7d" | "30d"): Promise<SandboxAnalytics>;
    logs(): Promise<SandboxLogs>;
    terminalTicket(): Promise<SandboxTerminalTicket>;
    toJSON(): SandboxInfo;
}
export {};
//# sourceMappingURL=sandboxes.d.ts.map