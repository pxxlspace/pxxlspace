import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PxxlAPIError, type Pxxl } from "./index.js";
import { CliError, EXIT } from "./cli-json.js";
import { flag, followDeployment, type PlatformContext } from "./cli-platform.js";

// `pxxl blueprint plan|apply|ls`: one pxxl.toml [blueprint] declares services,
// databases, shared variables and domains (docs.pxxl.app/deploy/blueprints).
// Apply never deletes anything.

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

export type BlueprintPlan = { blueprint: string; actions: BlueprintAction[]; warnings: string[]; changes: number };

const tty = () => !process.env.NO_COLOR && process.stdout.isTTY;
const paint = (code: number) => (value: string) => (tty() ? `\u001b[${code}m${value}\u001b[0m` : value);
const bold = paint(1);
const dim = paint(2);
const red = paint(31);
const green = paint(32);
const yellow = paint(33);
const print = (value = "") => process.stdout.write(`${value}\n`);

/** True when the pxxl.toml text has a [blueprint] table. */
export function hasBlueprint(toml: string): boolean {
  return /^\s*\[\s*blueprint\s*(\]|\.)/m.test(toml);
}

export async function readBlueprintToml(args: string[]): Promise<{ toml: string; dir: string; path: string }> {
  const dir = resolve(flag(args, "--dir") || ".");
  const path = resolve(dir, flag(args, "--file", "-f") || "pxxl.toml");
  let toml: string;
  try {
    toml = await readFile(path, "utf8");
  } catch {
    throw new CliError(`Missing ${path}. Add a [blueprint] section to pxxl.toml.`, "USAGE_ERROR", EXIT.usage, { hint: "See docs.pxxl.app/deploy/blueprints." });
  }
  if (!hasBlueprint(toml)) throw new CliError(`${path} has no [blueprint] section.`, "USAGE_ERROR", EXIT.usage, { hint: "See docs.pxxl.app/deploy/blueprints." });
  return { toml, dir, path };
}

function git(dir: string, args: string[]): Promise<string> {
  return new Promise((resolveGit) => {
    execFile("git", ["-C", dir, ...args], { timeout: 5000 }, (error, stdout) => resolveGit(error ? "" : String(stdout).trim()));
  });
}

/** The repository and branch services default to: the folder's origin remote and current branch. */
export async function gitDefaults(dir: string): Promise<{ repo: string; branch: string }> {
  const [repo, branch] = await Promise.all([git(dir, ["remote", "get-url", "origin"]), git(dir, ["rev-parse", "--abbrev-ref", "HEAD"])]);
  // Never send credentials embedded in a remote URL.
  const clean = repo.replace(/^(https?:\/\/)[^@/]+@/, "$1");
  return { repo: clean, branch: branch === "HEAD" ? "" : branch };
}

const symbols: Record<string, string> = { create: "+", add: "+", update: "~", set: "~", unchanged: "=" };

export function formatAction(a: BlueprintAction): string {
  const symbol = symbols[a.action] || "?";
  let line: string;
  if (a.kind === "env") line = `${symbol} variables of ${a.key}: ${(a.keys || []).join(", ")}`;
  else if (a.kind === "domain") line = `${symbol} domain ${a.domain} → ${a.key}`;
  else line = `${symbol} ${a.kind} ${a.key}${a.name ? ` (${a.name})` : ""}${a.detail ? ` ${dim(a.detail)}` : ""}`;
  if (a.status === "failed") return `${red("✗")} ${line}\n    ${red(a.error || "failed")}`;
  if (a.status === "skipped") return dim(`· ${line} (skipped)`);
  if (a.status === "done") return `${a.action === "unchanged" ? dim("=") : green("✓")} ${line.slice(2)}`;
  const colour = a.action === "unchanged" ? dim : a.action === "create" || a.action === "add" ? green : yellow;
  return colour(line);
}

export function printPlan(plan: BlueprintPlan, heading: string) {
  print(bold(heading));
  for (const action of plan.actions) print(`  ${formatAction(action)}`);
  for (const warning of plan.warnings || []) print(`  ${yellow("!")} ${warning}`);
}

async function send(pxxl: Pxxl, path: string, body: Record<string, unknown>): Promise<Record<string, any>> {
  return pxxl.request<Record<string, any>>(path, { method: "POST", body: JSON.stringify(body) });
}

export async function planBlueprint(pxxl: Pxxl, args: string[]): Promise<BlueprintPlan> {
  const { toml, dir } = await readBlueprintToml(args);
  const defaults = await gitDefaults(dir);
  return (await send(pxxl, "/cli/blueprints/plan", { toml, repo: flag(args, "--repo") || defaults.repo, branch: flag(args, "--branch") || defaults.branch })) as BlueprintPlan;
}

/**
 * Applies the blueprint. On a failed step the Gateway answers 422 with the
 * per-step result; that is returned with ok: false instead of thrown, so the
 * caller can show what was done.
 */
export async function applyBlueprint(pxxl: Pxxl, args: string[]): Promise<{ ok: boolean; result: BlueprintPlan; message: string }> {
  const { toml, dir } = await readBlueprintToml(args);
  const defaults = await gitDefaults(dir);
  const body = {
    toml,
    repo: flag(args, "--repo") || defaults.repo,
    branch: flag(args, "--branch") || defaults.branch,
    acceptExtraCharge: args.includes("--accept-extra-charge"),
  };
  try {
    const response = await send(pxxl, "/cli/blueprints/apply", body);
    return { ok: true, result: response.result as BlueprintPlan, message: String(response.message || "Blueprint applied") };
  } catch (error) {
    const details = error instanceof PxxlAPIError && error.details && typeof error.details === "object" ? (error.details as Record<string, any>) : {};
    if (error instanceof PxxlAPIError && error.status === 422 && details.result) {
      return { ok: false, result: details.result as BlueprintPlan, message: error.message };
    }
    throw error;
  }
}

function failedStep(result: BlueprintPlan): BlueprintAction | undefined {
  return result.actions.find((a) => a.status === "failed");
}

function applyError(result: BlueprintPlan, message: string): CliError {
  const step = failedStep(result);
  return new CliError(step ? `${message} ${step.kind} ${step.key}: ${step.error}` : message, "BLUEPRINT_APPLY_FAILED", EXIT.error, {
    hint: "Fix the failed step and apply again; finished steps are not repeated.",
    docsUrl: "https://docs.pxxl.app/deploy/blueprints",
  });
}

/** Deployments a blueprint apply started (one per created service). */
export function startedDeployments(result: BlueprintPlan): Array<{ service: string; deploymentId: string }> {
  return result.actions.filter((a) => a.kind === "service" && a.deploymentId).map((a) => ({ service: a.key, deploymentId: a.deploymentId as string }));
}

export async function blueprintCommand(pxxl: Pxxl, ctx: PlatformContext, args: string[]) {
  const sub = args[0] && !args[0].startsWith("-") ? args.shift() as string : "plan";
  const asJSON = args.includes("--json");
  if (sub === "plan") {
    const plan = await planBlueprint(pxxl, args);
    if (asJSON) return print(JSON.stringify({ ok: true, ...plan }, null, 2));
    printPlan(plan, `Blueprint ${plan.blueprint}: ${plan.changes} change${plan.changes === 1 ? "" : "s"}`);
    if (plan.changes > 0) print(dim("\nApply it with: pxxl blueprint apply"));
    return;
  }
  if (sub === "apply") {
    if (!asJSON && !args.includes("--yes")) {
      const plan = await planBlueprint(pxxl, args);
      printPlan(plan, `Blueprint ${plan.blueprint}: ${plan.changes} change${plan.changes === 1 ? "" : "s"}`);
      if (plan.changes === 0) return print(dim("\nNothing to change."));
      if (!ctx.interactive()) throw new CliError("Missing --yes: apply changes resources and needs --yes when not run in a terminal.", "USAGE_ERROR", EXIT.usage);
      if (!(await ctx.promptConfirm("Apply these changes?", true))) return print(dim("Nothing applied."));
    }
    const { ok, result, message } = await applyBlueprint(pxxl, args);
    const deployments = startedDeployments(result);
    if (asJSON) {
      if (!ok) {
        process.exitCode = EXIT.error;
        return print(JSON.stringify({ ok: false, error: { code: "BLUEPRINT_APPLY_FAILED", message, step: failedStep(result) || null }, ...result }, null, 2));
      }
      return print(JSON.stringify({ ok: true, ...result, deployments }, null, 2));
    }
    printPlan(result, ok ? `Applied blueprint ${result.blueprint}` : `Blueprint ${result.blueprint} applied in part`);
    if (!ok) throw applyError(result, message);
    for (const d of deployments) print(dim(`  ${d.service} is deploying: pxxl deployments get ${d.deploymentId} --follow`));
    return;
  }
  if (sub === "ls" || sub === "list") {
    const response = await pxxl.request<Record<string, any>>("/cli/blueprints");
    if (asJSON) return print(JSON.stringify({ ok: true, ...response }, null, 2));
    const blueprints = Array.isArray(response.blueprints) ? response.blueprints : [];
    if (!blueprints.length) return print(dim("No blueprints applied yet."));
    for (const bp of blueprints) {
      print(bold(bp.name));
      for (const r of bp.resources || []) print(`  ${r.kind} ${r.key}  ${dim(r.resourceId)}`);
    }
    return;
  }
  throw new Error(`Unknown blueprint command: ${sub}. Use plan, apply or ls.`);
}

/**
 * `pxxl up` in a folder whose pxxl.toml has a [blueprint]: apply it, redeploy
 * services that already existed, and wait for every deployment.
 */
export async function upWithBlueprint(pxxl: Pxxl, args: string[]) {
  const asJSON = args.includes("--json");
  const { ok, result, message } = await applyBlueprint(pxxl, args);
  if (!ok) {
    if (asJSON) {
      process.exitCode = EXIT.error;
      return print(JSON.stringify({ ok: false, error: { code: "BLUEPRINT_APPLY_FAILED", message, step: failedStep(result) || null }, ...result }, null, 2));
    }
    printPlan(result, `Blueprint ${result.blueprint} applied in part`);
    throw applyError(result, message);
  }
  if (!asJSON) printPlan(result, `Applied blueprint ${result.blueprint}`);
  const deployments = startedDeployments(result);
  for (const a of result.actions) {
    if (a.kind === "service" && a.action === "unchanged" && a.resourceId) {
      const started = await pxxl.redeployProject(a.resourceId, {});
      const id = String((started as Record<string, any>)?.deploymentId || "");
      if (id) deployments.push({ service: a.key, deploymentId: id });
    }
  }
  const outcomes: Array<{ service: string; deploymentId: string; status: string; ok: boolean }> = [];
  if (!args.includes("--detach")) {
    for (const d of deployments) {
      if (!asJSON) print(dim(`\nWaiting for ${d.service} (${d.deploymentId})`));
      const outcome = await followDeployment(pxxl, d.deploymentId, { quiet: asJSON || args.includes("--quiet") });
      outcomes.push({ ...d, status: outcome.status, ok: outcome.ok });
      if (!outcome.ok) process.exitCode = outcome.timedOut ? EXIT.timeout : EXIT.deploymentFailed;
    }
  }
  const allOk = outcomes.every((o) => o.ok);
  if (asJSON) return print(JSON.stringify({ ok: allOk, blueprint: result.blueprint, actions: result.actions, warnings: result.warnings, deployments: outcomes.length ? outcomes : deployments }, null, 2));
  for (const o of outcomes) print(`${o.ok ? green("✓") : red("✗")} ${o.service} ${o.status}${o.ok ? "" : dim(`  pxxl errors ${o.deploymentId}`)}`);
}

export const blueprintHelp = `pxxl blueprint: create a whole stack from pxxl.toml

  pxxl blueprint plan    Show what apply would create or change
  pxxl blueprint apply   Create missing services and databases, set variables, add domains
  pxxl blueprint ls      List applied blueprints and their resources

Options:
  --file <path>          pxxl.toml to read (default ./pxxl.toml)
  --dir <path>           Folder to read it from
  --repo <url>           Repository for services without repo (default: git origin)
  --branch <name>        Branch for services without branch (default: current branch)
  --accept-extra-charge  Allow databases beyond your plan's allowance (monthly fee)
  --yes                  Apply without asking
  --json                 Print one JSON result

Apply never deletes anything. pxxl up applies the blueprint, then deploys.`;

