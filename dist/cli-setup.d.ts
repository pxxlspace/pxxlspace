export declare const MCP_SERVER_NAME = "pxxl";
export declare const setupHelp: string;
export type AgentId = "claude" | "codex" | "cursor" | "opencode";
export type AgentTarget = {
    id: AgentId;
    name: string;
    /** Folder whose presence means the agent is installed. */
    home: string;
    /** Where the Pxxl skill goes. */
    skillDir: string;
    /** Binary that also counts as installed. */
    binary: string;
};
export declare function agentTargets(home?: string): AgentTarget[];
declare function onPath(binary: string): Promise<boolean>;
/** The agents to set up: the ones asked for, else the ones installed here. */
export declare function selectAgents(targets: AgentTarget[], only?: string, isInstalled?: typeof onPath): Promise<AgentTarget[]>;
/** Cursor's ~/.cursor/mcp.json with the Pxxl server set (other servers kept). */
export declare function mergeCursorMcp(existing: string | undefined, url: string, key: string): string;
/** OpenCode's opencode.json with the Pxxl server set (other settings kept). */
export declare function mergeOpenCodeMcp(existing: string | undefined, url: string, key: string): string;
/**
 * Codex's config.toml with a [mcp_servers.pxxl] table. Edits the text rather
 * than re-serializing, so the rest of the file (comments, order) is untouched.
 */
export declare function mergeCodexMcp(existing: string | undefined, url: string, key: string): string;
type SetupContext = {
    version: string;
    mcpEndpoint: string;
    /** Saves and validates an API key, as pxxl login does. */
    login: (apiKey: string) => Promise<void>;
    /** Throws when the MCP key is refused. */
    checkMcpKey: (key: string) => Promise<void>;
    /** The skill text shipped with this package. */
    readSkill: () => Promise<string>;
};
export declare function setupCommand(args: string[], ctx: SetupContext): Promise<void>;
export {};
//# sourceMappingURL=cli-setup.d.ts.map