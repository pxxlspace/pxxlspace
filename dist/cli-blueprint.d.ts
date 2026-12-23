import { type Pxxl } from "./index.js";
import { type PlatformContext } from "./cli-platform.js";
export type BlueprintAction = {
    kind: string;
    key: string;
    action: string;
    name?: string;
    resourceId?: string;
    keys?: string[];
    domain?: string;
    detail?: string;
    status?: string;
    error?: string;
    deploymentId?: string;
};
export type BlueprintPlan = {
    blueprint: string;
    actions: BlueprintAction[];
    warnings: string[];
    changes: number;
};
/** True when the pxxl.toml text has a [blueprint] table. */
export declare function hasBlueprint(toml: string): boolean;
export declare function readBlueprintToml(args: string[]): Promise<{
    toml: string;
    dir: string;
    path: string;
}>;
/** The repository and branch services default to: the folder's origin remote and current branch. */
export declare function gitDefaults(dir: string): Promise<{
    repo: string;
    branch: string;
}>;
export declare function formatAction(a: BlueprintAction): string;
export declare function printPlan(plan: BlueprintPlan, heading: string): void;
export declare function planBlueprint(pxxl: Pxxl, args: string[]): Promise<BlueprintPlan>;
/**
 * Applies the blueprint. On a failed step the Gateway answers 422 with the
 * per-step result; that is returned with ok: false instead of thrown, so the
 * caller can show what was done.
 */
export declare function applyBlueprint(pxxl: Pxxl, args: string[]): Promise<{
    ok: boolean;
    result: BlueprintPlan;
    message: string;
}>;
/** Deployments a blueprint apply started (one per created service). */
export declare function startedDeployments(result: BlueprintPlan): Array<{
    service: string;
    deploymentId: string;
}>;
export declare function blueprintCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]): Promise<boolean | undefined>;
/**
 * `pxxl up` in a folder whose pxxl.toml has a [blueprint]: apply it, redeploy
 * services that already existed, and wait for every deployment.
 */
export declare function upWithBlueprint(pxxl: Pxxl, args: string[]): Promise<boolean | undefined>;
export declare const blueprintHelp = "pxxl blueprint: create a whole stack from pxxl.toml\n\n  pxxl blueprint plan    Show what apply would create or change\n  pxxl blueprint apply   Create missing services and databases, set variables, add domains\n  pxxl blueprint ls      List applied blueprints and their resources\n\nOptions:\n  --file <path>          pxxl.toml to read (default ./pxxl.toml)\n  --dir <path>           Folder to read it from\n  --repo <url>           Repository for services without repo (default: git origin)\n  --branch <name>        Branch for services without branch (default: current branch)\n  --accept-extra-charge  Allow databases beyond your plan's allowance (monthly fee)\n  --yes                  Apply without asking\n  --json                 Print one JSON result\n\nApply never deletes anything. pxxl up applies the blueprint, then deploys.";
//# sourceMappingURL=cli-blueprint.d.ts.map