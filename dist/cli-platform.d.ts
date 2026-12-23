import { type Pxxl } from "./index.js";
export type PlatformContext = {
    resolveProject: (args: string[]) => Promise<string>;
    promptSelect: <T extends string>(label: string, options: Array<{
        label: string;
        value: T;
        name?: string;
        hidden?: boolean;
    }>) => Promise<T>;
    promptConfirm: (label: string, defaultValue: boolean) => Promise<boolean>;
    promptText: (label: string, defaultValue?: string) => Promise<string>;
    interactive: () => boolean;
};
export declare function flag(args: string[], ...names: string[]): string | undefined;
export declare function words(args: string[]): string[];
export declare const statusTone: (status: string) => string;
/** The project object out of the Gateway's several response shapes. */
export declare const projectOf: (value: unknown) => Record<string, any>;
export declare const deploymentsOf: (value: unknown) => Record<string, any>[];
export declare const deploymentFrom: (value: unknown) => Record<string, any>;
export declare const deploymentStatus: (deployment: Record<string, any>) => string;
export declare function projectUrl(project: Record<string, any>): string;
/** Stream a deployment's build logs and wait until it finishes. Returns the final deployment. */
export declare function followDeployment(pxxl: Pxxl, deploymentId: string, options?: {
    quiet?: boolean;
    timeoutMs?: number;
}): Promise<{
    deployment: Record<string, any>;
    status: string;
    ok: boolean;
    timedOut?: undefined;
} | {
    deployment: Record<string, any>;
    status: string;
    ok: boolean;
    timedOut: boolean;
}>;
export declare function logLines(value: unknown): Array<{
    timestamp: string;
    time: string;
    content: string;
}>;
export declare function linkCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function unlinkCommand(args: string[]): Promise<boolean | undefined>;
/** Every variable with its value: plain values from the list, secrets revealed one by one. */
export declare function pullEnv(pxxl: Pxxl, projectId: string): Promise<Record<string, string>>;
export declare function envCommand(pxxl: Pxxl, ctx: PlatformContext, sub: string, args: string[]): Promise<boolean | undefined>;
export declare function devCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<void>;
/** Reads a dotenv file into a map; missing file means no values. */
export declare function parseEnvFile(body: string): Record<string, string>;
/**
 * The environment `pxxl run` gives the child: Pxxl's variables, then any
 * --env-file values, then the shell (the shell always wins, so one value can
 * be overridden for a single run).
 */
export declare function mergeRunEnv(pxxlEnv: Record<string, string>, fileEnv: Record<string, string>, shell: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
/** Splits `pxxl run [flags] -- <command...>` into the command and its arguments. */
export declare function runArgv(args: string[]): string[];
export declare function runCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<void>;
export declare function lsCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function rollbackCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function cancelCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean>;
export declare function rebuildCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function errorsCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
/**
 * `pxxl watch`: follow the deployment that is building now, or wait for the
 * next one (a git push, a dashboard redeploy) and follow it to the end.
 */
export declare function watchCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<void>;
/** `pxxl logs --build` / `--deployment <id>`: a deployment's build log, followed live with -f. */
export declare function deploymentLogsCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[], deploymentId?: string): Promise<boolean | void>;
/** Follow a deployment (unless --no-wait) and print how it ended. */
export declare function reportDeployment(pxxl: Pxxl, deploymentId: string, args: string[], fallbackUrl?: string): Promise<void>;
export declare function lifecycleCommand(pxxl: Pxxl, ctx: PlatformContext, action: "restart" | "pause" | "resume", args: string[]): Promise<boolean | void>;
export declare function healthCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function metricsCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function cacheCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function curlCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function removeCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
export declare function projectSettingsCommand(pxxl: Pxxl, ctx: PlatformContext, sub: string, args: string[]): Promise<boolean | void>;
//# sourceMappingURL=cli-platform.d.ts.map