import type { Pxxl } from "./index.js";
import { type PlatformContext } from "./cli-platform.js";
/** The command is everything after `run` that isn't a pxxl flag, or what follows `--`. */
export declare function jobCommandFromArgs(args: string[]): string;
export declare function jobTimeoutSeconds(value: string | undefined): number | undefined;
export declare function runJobCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
/** Prints the job's output as it arrives and returns the finished job. Ctrl-C cancels it. */
export declare function followJob(pxxl: Pxxl, projectId: string, jobId: string, options?: {
    cancelOnInterrupt?: boolean;
}): Promise<Record<string, any>>;
export declare function jobsCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
//# sourceMappingURL=cli-jobs.d.ts.map