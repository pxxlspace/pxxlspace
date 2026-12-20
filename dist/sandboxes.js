import { PxxlAPIError } from "./index.js";
/** A snapshot failed to save, or waiting for it gave up. */
export class SandboxSnapshotError extends Error {
    snapshot;
    constructor(message, snapshot) {
        super(message);
        this.snapshot = snapshot;
        this.name = "SandboxSnapshotError";
    }
}
export class SandboxError extends Error {
    sandbox;
    constructor(message, sandbox) {
        super(message);
        this.sandbox = sandbox;
        this.name = "SandboxError";
    }
}
const enc = encodeURIComponent;
const NodeBuffer = globalThis.Buffer;
/** @internal */
export function bytesToBase64(bytes) {
    if (NodeBuffer)
        return NodeBuffer.from(bytes).toString("base64");
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(binary);
}
/** @internal A Buffer in Node, a Uint8Array elsewhere. */
export function base64ToBytes(value) {
    if (NodeBuffer)
        return NodeBuffer.from(value, "base64");
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1)
        bytes[index] = binary.charCodeAt(index);
    return bytes;
}
/** `label=key:value` query parameters (AND). */
function labelQuery(labels) {
    return Object.entries(labels || {}).map(([key, value]) => `label=${enc(value === true ? key : `${key}:${value}`)}`).join("&");
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** True for every paused state, including the legacy names. */
export function isSandboxPaused(status) {
    return !!status && (status.startsWith("paused") || status === "stopped");
}
/** The low-level sandbox API. `pxxl.sandboxes.create()` and `get()` return a `Sandbox` handle. */
export class PxxlSandboxes {
    client;
    defaultTeamId;
    /** Saved sandboxes to start new ones from. */
    snapshots;
    constructor(client, defaultTeamId) {
        this.client = client;
        this.defaultTeamId = defaultTeamId;
        this.snapshots = new PxxlSandboxSnapshots(client, this, defaultTeamId);
    }
    /** @internal */
    path(suffix = "", teamId = this.defaultTeamId) {
        const query = teamId ? `${suffix.includes("?") ? "&" : "?"}teamId=${enc(teamId)}` : "";
        return `/sandboxes${suffix}${query}`;
    }
    call(method, suffix, body, teamId) {
        return this.client.request(this.path(suffix, teamId), { method, body: body === undefined ? undefined : JSON.stringify(body) });
    }
    /** Create a sandbox. It starts as `creating`; `await sandbox.waitUntilReady()` for `running`. */
    async create(options = {}) {
        const { teamId, ...body } = options;
        const result = await this.call("POST", "", body, teamId);
        return new Sandbox(this, result.sandbox, teamId ?? this.defaultTeamId);
    }
    /**
     * Your sandboxes, month-to-date spend and the current rates. `labels`
     * keeps only sandboxes with every given label (`true` matches any value).
     */
    async list(input = {}) {
        const teamId = input.teamId ?? this.defaultTeamId;
        const query = labelQuery(input.labels);
        const result = await this.call("GET", query ? `?${query}` : "", undefined, teamId);
        return { ...result, sandboxes: (result.sandboxes || []).map((info) => new Sandbox(this, info, teamId)) };
    }
    /** A handle to an existing sandbox. */
    async get(id, input = {}) {
        const teamId = input.teamId ?? this.defaultTeamId;
        return new Sandbox(this, await this.info(id, teamId), teamId);
    }
    connect(id, input = {}) { return this.get(id, input); }
    /** Rates, sizes, templates and plan limits. Public: no API key needed. */
    pricing() { return this.client.request("/sandboxes/pricing"); }
    /** The templates with their runtime versions. Public: no API key needed. */
    async templates() { return (await this.pricing()).templates || []; }
    /**
     * The account at a glance: running and paused counts, $/hour now, spend,
     * vCPU-hours and GB-hours this month, reserved storage, wallet runway and
     * hints (idle sandboxes worth stopping, a wallet about to run out).
     */
    async summary(input = {}) {
        return (await this.call("GET", "/summary", undefined, input.teamId ?? this.defaultTeamId)).data;
    }
    /** The sandbox's current JSON. */
    async info(id, teamId = this.defaultTeamId) {
        return (await this.call("GET", `/${enc(id)}`, undefined, teamId)).sandbox;
    }
    /** The URL to open the preview. For a private preview it carries a 12-hour token. */
    previewLink(id, teamId = this.defaultTeamId) {
        return this.call("POST", `/${enc(id)}/preview-link`, undefined, teamId);
    }
    /** Change the name, auto-stop, preview access or labels (`labels` replaces them all). */
    async update(id, input, teamId = this.defaultTeamId) {
        return (await this.call("PATCH", `/${enc(id)}`, input, teamId)).sandbox;
    }
    /**
     * Change the outbound network policy. New connections follow it at once;
     * open ones are not cut. `egressApplied: false` (with a `message`) means it
     * applies at the next start. 400 for invalid entries, 409 when the server
     * cannot enforce policies.
     */
    async setNetwork(id, egress, teamId = this.defaultTeamId) {
        const result = await this.call("PATCH", `/${enc(id)}`, { egress }, teamId);
        return { sandbox: result.sandbox, egressApplied: result.egressApplied !== false, ...(result.message ? { message: result.message } : {}) };
    }
    async start(id, teamId = this.defaultTeamId) {
        return (await this.call("POST", `/${enc(id)}/start`, undefined, teamId)).sandbox;
    }
    async stop(id, teamId = this.defaultTeamId) {
        return (await this.call("POST", `/${enc(id)}/stop`, undefined, teamId)).sandbox;
    }
    delete(id, teamId = this.defaultTeamId) { return this.call("DELETE", `/${enc(id)}`, undefined, teamId); }
    logs(id, teamId = this.defaultTeamId) { return this.call("GET", `/${enc(id)}/logs`, undefined, teamId); }
    usage(id, teamId = this.defaultTeamId) { return this.call("GET", `/${enc(id)}/usage`, undefined, teamId); }
    /** Preview URL traffic (requests, visitors, bandwidth) for 24h, 7d or 30d. */
    analytics(id, timeframe = "24h", teamId = this.defaultTeamId) {
        return this.call("GET", `/${enc(id)}/analytics?timeframe=${timeframe}`, undefined, teamId);
    }
    /** A short-lived WebSocket URL for an interactive shell (only when terminals are enabled). */
    terminalTicket(id, teamId = this.defaultTeamId) { return this.call("POST", `/${enc(id)}/terminal/ticket`, undefined, teamId); }
    async listFiles(id, path, teamId = this.defaultTeamId) {
        const result = await this.call("GET", `/${enc(id)}/files${path ? `?path=${enc(path)}` : ""}`, undefined, teamId);
        return result.files || [];
    }
    /** A file. With `{ encoding: "base64" }` the content comes back base64-encoded (binary-safe). */
    readFile(id, path, options = {}, teamId = this.defaultTeamId) {
        return this.call("GET", `/${enc(id)}/file?path=${enc(path)}${options.encoding ? `&encoding=${options.encoding}` : ""}`, undefined, teamId);
    }
    /** Write a file (up to 2 MB). A string is written as text; bytes go base64-encoded. Parent directories are created. */
    writeFile(id, path, content, teamId = this.defaultTeamId) {
        const body = typeof content === "string" ? { path, content } : { path, content: bytesToBase64(content), encoding: "base64" };
        return this.call("PUT", `/${enc(id)}/file`, body, teamId);
    }
    /** Processes running in the sandbox. */
    async processes(id, teamId = this.defaultTeamId) {
        return (await this.call("GET", `/${enc(id)}/processes`, undefined, teamId)).processes || [];
    }
    /** Signal a process (TERM by default). A 404 means no such process. */
    kill(id, pid, signal = "TERM", teamId = this.defaultTeamId) {
        return this.call("DELETE", `/${enc(id)}/processes/${enc(String(pid))}?signal=${enc(signal)}`, undefined, teamId);
    }
    /**
     * Run a shell command. With `onOutput`, output streams as it is produced
     * (NDJSON); without it the call returns once the command ends.
     */
    async exec(id, command, options = {}, teamId = this.defaultTeamId) {
        const body = JSON.stringify({ command, workdir: options.workdir, timeoutSeconds: options.timeoutSeconds, background: options.background || undefined });
        const path = this.path(`/${enc(id)}/exec`, teamId);
        if (options.background) {
            const started = await this.client.request(path, { method: "POST", body, signal: options.signal });
            return { ...started, exitCode: 0, output: "", timedOut: false };
        }
        if (!options.onOutput)
            return this.client.request(path, { method: "POST", body, signal: options.signal });
        const response = await this.client.rawRequest(path, { method: "POST", body, signal: options.signal, headers: { Accept: "application/x-ndjson" } });
        const type = response.headers.get("Content-Type") || "";
        if (!/ndjson|jsonl|stream/i.test(type) || !response.body) {
            // The Gateway answered in plain JSON: hand the whole output over at once.
            const result = (await response.json());
            if (result.output)
                options.onOutput(result.output);
            return result;
        }
        return readExecStream(response.body, options.onOutput);
    }
}
/**
 * Snapshots: `pxxl.sandboxes.snapshots`. Take one with `sandbox.snapshot()`,
 * start from one with `pxxl.sandboxes.create({ snapshotId })`. Plus keeps 5,
 * Pro 25, Enterprise 100.
 */
export class PxxlSandboxSnapshots {
    client;
    sandboxes;
    defaultTeamId;
    constructor(client, sandboxes, defaultTeamId) {
        this.client = client;
        this.sandboxes = sandboxes;
        this.defaultTeamId = defaultTeamId;
    }
    call(method, suffix, body, teamId) {
        return this.client.request(this.sandboxes.path(suffix, teamId ?? this.defaultTeamId), { method, body: body === undefined ? undefined : JSON.stringify(body) });
    }
    /** Your snapshots, newest first; `sandboxId` keeps those taken from one sandbox. */
    async list(input = {}) {
        const query = input.sandboxId ? `?sandboxId=${enc(input.sandboxId)}` : "";
        return (await this.call("GET", `/snapshots${query}`, undefined, input.teamId)).snapshots || [];
    }
    async get(id, input = {}) {
        return (await this.call("GET", `/snapshots/${enc(id)}`, undefined, input.teamId)).snapshot;
    }
    /**
     * Delete a snapshot. 409 while sandboxes still use it (the error's
     * `details.sandboxIds` lists them) or while it is still saving.
     */
    delete(id, input = {}) {
        return this.call("DELETE", `/snapshots/${enc(id)}`, undefined, input.teamId);
    }
    /**
     * Snapshot a running sandbox (409 when it is not running, 403 over the plan's
     * limit). Waits until the snapshot is ready unless `wait: false`; throws
     * SandboxSnapshotError if saving fails.
     */
    async create(sandboxId, options = {}) {
        const { name, wait = true, timeoutMs, intervalMs, teamId } = options;
        const { snapshot } = await this.call("POST", `/${enc(sandboxId)}/snapshots`, name === undefined ? {} : { name }, teamId);
        return wait ? this.waitUntilReady(snapshot, { timeoutMs, intervalMs, teamId }) : snapshot;
    }
    /** Poll until the snapshot is ready. Throws SandboxSnapshotError when it fails or `timeoutMs` passes (default 5 min). */
    async waitUntilReady(snapshot, options = {}) {
        let current = typeof snapshot === "string" ? await this.get(snapshot, { teamId: options.teamId }) : snapshot;
        const until = Date.now() + (options.timeoutMs ?? 300_000);
        const interval = options.intervalMs ?? 2000;
        for (;;) {
            if (current.status === "ready")
                return current;
            if (current.status === "failed")
                throw new SandboxSnapshotError(`Snapshot ${current.name || current.id} failed${current.error ? `: ${current.error}` : ""}`, current);
            if (Date.now() >= until)
                throw new SandboxSnapshotError(`Snapshot ${current.name || current.id} is still ${current.status}; gave up waiting`, current);
            await sleep(interval);
            current = await this.get(current.id, { teamId: options.teamId });
        }
    }
}
async function readExecStream(body, onOutput) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let output = "";
    const handle = (line) => {
        if (!line.trim())
            return undefined;
        let event;
        try {
            event = JSON.parse(line);
        }
        catch {
            return undefined;
        }
        if (event.type === "output") {
            const data = String(event.data ?? "");
            output += data;
            onOutput(data);
            return undefined;
        }
        if (event.type === "exit") {
            return {
                exitCode: Number(event.exitCode ?? 0),
                output: typeof event.output === "string" ? event.output : output,
                timedOut: Boolean(event.timedOut),
                truncated: Boolean(event.truncated),
                durationMs: typeof event.durationMs === "number" ? event.durationMs : undefined,
            };
        }
        if (event.type === "error")
            throw new PxxlAPIError(String(event.message || "The command failed in the sandbox"), 502, event);
        return undefined;
    };
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (value)
                buffered += decoder.decode(value, { stream: true });
            if (done)
                buffered += decoder.decode();
            let newline = buffered.indexOf("\n");
            while (newline >= 0) {
                const result = handle(buffered.slice(0, newline));
                buffered = buffered.slice(newline + 1);
                if (result)
                    return result;
                newline = buffered.indexOf("\n");
            }
            if (done) {
                const result = handle(buffered);
                if (result)
                    return result;
                throw new PxxlAPIError("The sandbox closed the output stream before the command finished", 502, { output });
            }
        }
    }
    finally {
        reader.cancel().catch(() => { });
    }
}
/** One sandbox. Fields reflect the last fetch; call `refresh()` for fresh ones. */
export class Sandbox {
    api;
    teamId;
    data;
    constructor(api, info, teamId) {
        this.api = api;
        this.teamId = teamId;
        this.data = info;
    }
    get info() { return this.data; }
    get id() { return this.data.id; }
    get name() { return this.data.name; }
    get status() { return this.data.status; }
    get template() { return this.data.template; }
    get labels() { return this.data.labels || {}; }
    /** The outbound network policy (allow-all when the API did not say). */
    get egress() { return this.data.egress || { mode: "allow-all", allow: [] }; }
    get domain() { return this.data.domain || undefined; }
    /** The public URL of the app on $PORT (3000) inside the sandbox. */
    get previewUrl() {
        return this.data.previewUrl || (this.data.domain ? `https://${this.data.domain}` : undefined);
    }
    get hourlyUsd() { return this.data.hourlyUsd; }
    get isRunning() { return this.data.status === "running"; }
    get isPaused() { return isSandboxPaused(this.data.status); }
    /** The preview URL, fetching the sandbox once if it is not known yet. */
    async getPreviewUrl() {
        if (!this.previewUrl)
            await this.refresh();
        return this.previewUrl;
    }
    /** Fetch the latest status and fields. */
    async refresh() {
        this.data = await this.api.info(this.id, this.teamId);
        return this;
    }
    /** Poll until the sandbox is running. Throws SandboxError if it fails or `timeoutMs` passes (default 3 min). */
    async waitUntilReady(options = {}) {
        const until = Date.now() + (options.timeoutMs ?? 180_000);
        const interval = options.intervalMs ?? 2000;
        for (;;) {
            if (this.status === "running")
                return this;
            if (this.status === "failed")
                throw new SandboxError(`Sandbox ${this.name || this.id} failed to start`, this.data);
            if (Date.now() >= until)
                throw new SandboxError(`Sandbox ${this.name || this.id} is still ${this.status}; gave up waiting`, this.data);
            await sleep(interval);
            await this.refresh();
        }
    }
    exec(command, options = {}) { return this.api.exec(this.id, command, options, this.teamId); }
    files = {
        read: (async (path, options = {}) => {
            if (!options.binary)
                return (await this.api.readFile(this.id, path, {}, this.teamId)).content;
            return base64ToBytes((await this.api.readFile(this.id, path, { encoding: "base64" }, this.teamId)).content || "");
        }),
        get: (path, options = {}) => this.api.readFile(this.id, path, options, this.teamId),
        write: (path, content) => this.api.writeFile(this.id, path, content, this.teamId),
        /** Files under `path` (default /workspace). */
        list: (path) => this.api.listFiles(this.id, path, this.teamId),
    };
    /** Start or resume. Needs a wallet balance of at least $0.25. */
    async start() {
        const info = await this.api.start(this.id, this.teamId);
        if (info)
            this.data = info;
        else
            await this.refresh();
        return this;
    }
    resume() { return this.start(); }
    /** Pause. /workspace is kept and billing stops. */
    async stop() {
        const info = await this.api.stop(this.id, this.teamId);
        if (info)
            this.data = info;
        else
            await this.refresh();
        return this;
    }
    pause() { return this.stop(); }
    /** Delete the sandbox and its /workspace. Cannot be undone. */
    delete() { return this.api.delete(this.id, this.teamId); }
    /** A link that opens the preview (with a 12-hour token when the preview is private). */
    previewLink() { return this.api.previewLink(this.id, this.teamId); }
    /** Make the preview URL public or private. */
    setPreviewAccess(access) { return this.update({ previewAccess: access }); }
    async update(input) {
        this.data = await this.api.update(this.id, input, this.teamId);
        return this;
    }
    /** Pause after this many idle minutes (0-1440; 0 = never). */
    setAutoStop(minutes) { return this.update({ autoStopMinutes: minutes }); }
    /** Replace the labels (`{}` clears them). */
    setLabels(labels) { return this.update({ labels }); }
    /**
     * Change the outbound network policy: `{ mode: "deny-all" }`,
     * `{ allow: ["github.com", "*.npmjs.org"] }` or `{ mode: "allow-all" }`.
     * `egressApplied: false` means it applies at the next start.
     */
    async setNetwork(policy) {
        const result = await this.api.setNetwork(this.id, policy, this.teamId);
        if (result.sandbox)
            this.data = result.sandbox;
        return result;
    }
    /**
     * Save the home directory and /workspace as a snapshot (the sandbox must be
     * running). Waits until it is ready unless `wait: false`; throws
     * SandboxSnapshotError if saving fails. Start from it with
     * `pxxl.sandboxes.create({ snapshotId })`.
     */
    snapshot(options = {}) {
        return this.api.snapshots.create(this.id, { ...options, teamId: this.teamId });
    }
    /** Snapshots taken from this sandbox. */
    snapshots() { return this.api.snapshots.list({ sandboxId: this.id, teamId: this.teamId }); }
    /** Processes running in the sandbox (pid, ppid, elapsed seconds, CPU %, memory, command). */
    processes() { return this.api.processes(this.id, this.teamId); }
    /** Signal a process (TERM by default; KILL, INT or HUP). */
    kill(pid, signal = "TERM") { return this.api.kill(this.id, pid, signal, this.teamId); }
    usage() { return this.api.usage(this.id, this.teamId); }
    analytics(timeframe = "24h") { return this.api.analytics(this.id, timeframe, this.teamId); }
    logs() { return this.api.logs(this.id, this.teamId); }
    terminalTicket() { return this.api.terminalTicket(this.id, this.teamId); }
    toJSON() { return this.data; }
}
