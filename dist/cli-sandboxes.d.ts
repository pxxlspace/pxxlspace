import { type EgressPolicy, type Pxxl, type SandboxEgress } from "./index.js";
import type { PlatformContext } from "./cli-platform.js";
/** $4.32, $0.048, $0.0012: enough digits to see small per-second amounts. */
export declare const usd: (value: unknown) => string;
export declare const sandboxStatus: (status: string) => string;
export declare const sandboxHelp: string;
/** "internet", "no internet" or "only github.com, *.npmjs.org". */
export declare const networkText: (egress?: Partial<SandboxEgress>) => string;
/**
 * The egress policy the flags ask for, or undefined. `--allow` (repeat) is an
 * allowlist; `--no-internet`/`--deny-all` blocks everything; `--allow-all` opens it.
 */
export declare function egressFromFlags(allow: string[], has: (name: string) => boolean, allowAllFlag?: boolean): EgressPolicy | undefined;
/** Run `pxxl sandbox …`. `getClient(false)` may return a client without an API key (for pricing). */
export declare function sandboxCommand(getClient: (needsKey: boolean) => Promise<Pxxl>, ctx: PlatformContext, args: string[]): Promise<boolean | void>;
//# sourceMappingURL=cli-sandboxes.d.ts.map