// Machine-readable CLI output for scripts and AI agents (`--json`).
// The error schema and exit codes are a stable contract documented at
// https://docs.pxxl.app/cli/errors — add fields and codes, never rename them.
import { Pxxl, PxxlAPIError } from "./index.js";
import { followDeployment, projectUrl } from "./cli-platform.js";

export const EXIT = {
  ok: 0,
  error: 1,
  usage: 2,
  auth: 3,
  forbidden: 4,
  notFound: 5,
  deploymentFailed: 6,
  planLimit: 7,
  unavailable: 8,
  timeout: 9,
  rateLimited: 10,
} as const;

export const ERRORS_DOCS_URL = "https://docs.pxxl.app/cli/errors";

export interface CliErrorBody {
  code: string;
  message: string;
  hint: string;
  docsUrl: string;
  deploymentId: string | null;
  phase: string | null;
  status?: number;
}

/** An error the CLI raises itself with a known code and exit code. */
export class CliError extends Error {
  constructor(message: string, readonly code: string, readonly exitCode: number, readonly extra: Partial<CliErrorBody> = {}) {
    super(message);
    this.name = "CliError";
  }
}

function anchor(code: string): string {
  return `${ERRORS_DOCS_URL}#${code.toLowerCase().replace(/_/g, "-")}`;
}

function fromStatus(status: number, upgrade: boolean): { code: string; exit: number; hint: string } {
  if (upgrade || status === 402) return { code: "PLAN_LIMIT", exit: EXIT.planLimit, hint: "Upgrade the plan or free up the limit, then retry." };
  if (status === 0) return { code: "NETWORK_ERROR", exit: EXIT.unavailable, hint: "Check the internet connection and retry." };
  if (status === 401) return { code: "UNAUTHORIZED", exit: EXIT.auth, hint: "Set PXXL_API_KEY or run pxxl login --api-key <key>." };
  if (status === 403) return { code: "FORBIDDEN", exit: EXIT.forbidden, hint: "Use a key whose scopes and projects allow this call." };
  if (status === 404) return { code: "NOT_FOUND", exit: EXIT.notFound, hint: "Check the id, and that the key can see this project." };
  if (status === 409) return { code: "CONFLICT", exit: EXIT.error, hint: "Wait for the running operation to finish, then retry." };
  if (status === 429) return { code: "RATE_LIMITED", exit: EXIT.rateLimited, hint: "Wait a little and retry with backoff." };
  if (status >= 500) return { code: "PXXL_UNAVAILABLE", exit: EXIT.unavailable, hint: "Pxxl had a problem. Retry; check status.pxxl.app if it keeps failing." };
  if (status >= 400) return { code: "BAD_REQUEST", exit: EXIT.usage, hint: "Check the command's arguments." };
  return { code: "ERROR", exit: EXIT.error, hint: "" };
}

/** Converts any thrown value into the stable error body and its exit code. */
export function describeError(error: unknown): { body: CliErrorBody; exitCode: number } {
  if (error instanceof CliError) {
    return {
      exitCode: error.exitCode,
      body: { code: error.code, message: error.message, hint: error.extra.hint || "", docsUrl: error.extra.docsUrl || anchor(error.code), deploymentId: error.extra.deploymentId ?? null, phase: error.extra.phase ?? null },
    };
  }
  if (error instanceof PxxlAPIError) {
    const mapped = fromStatus(error.status, error.upgradeRequired);
    const details = (error.details && typeof error.details === "object" ? error.details : {}) as Record<string, unknown>;
    const code = typeof error.code === "string" && error.code ? error.code : mapped.code;
    return {
      exitCode: mapped.exit,
      body: {
        code,
        message: error.message,
        hint: typeof details.hint === "string" ? details.hint : mapped.hint,
        docsUrl: typeof details.docsUrl === "string" ? details.docsUrl : anchor(code),
        deploymentId: typeof details.deploymentId === "string" ? details.deploymentId : null,
        phase: typeof details.phase === "string" ? details.phase : null,
        status: error.status,
      },
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/^(Missing |Unknown |Usage:|Invalid )/.test(message) || / is required\b/.test(message)) {
    return { exitCode: EXIT.usage, body: { code: "USAGE_ERROR", message, hint: "Run pxxl help <command>.", docsUrl: anchor("USAGE_ERROR"), deploymentId: null, phase: null } };
  }
  if (/pxxl login|PXXL_API_KEY|not logged in/i.test(message)) {
    return { exitCode: EXIT.auth, body: { code: "UNAUTHORIZED", message, hint: "Set PXXL_API_KEY or run pxxl login --api-key <key>.", docsUrl: anchor("UNAUTHORIZED"), deploymentId: null, phase: null } };
  }
  return { exitCode: EXIT.error, body: { code: "ERROR", message, hint: "", docsUrl: anchor("ERROR"), deploymentId: null, phase: null } };
}

/** Prints the failure as JSON on stdout ({ ok: false, error }) and sets the exit code. */
export function printJSONError(error: unknown) {
  const { body, exitCode } = describeError(error);
  process.stdout.write(`${JSON.stringify({ ok: false, error: body }, null, 2)}\n`);
  process.exitCode = exitCode;
}

/** The structured error of a failed deployment, from GET /cli/deployments/:id. */
export function deploymentError(deployment: Record<string, unknown>, deploymentId: string, status: string, timedOut = false): CliErrorBody {
  if (timedOut) {
    return { code: "DEPLOY_WAIT_TIMEOUT", message: "Stopped waiting for the deployment after 30 minutes; it may still finish.", hint: `Check later with pxxl deployments get ${deploymentId} --json.`, docsUrl: anchor("DEPLOY_WAIT_TIMEOUT"), deploymentId, phase: null };
  }
  const error = (deployment.error && typeof deployment.error === "object" ? deployment.error : {}) as Record<string, unknown>;
  const str = (value: unknown) => (typeof value === "string" && value ? value : "");
  const code = str(error.code) || (/cancel/i.test(status) ? "DEPLOYMENT_CANCELLED" : "DEPLOY_FAILED");
  return {
    code,
    message: str(error.message) || `Deployment ${status || "failed"}.`,
    hint: str(error.hint) || `Read the errors with pxxl errors ${deploymentId}.`,
    docsUrl: str(error.docsUrl) || anchor(code),
    deploymentId: str(error.deploymentId) || deploymentId,
    phase: str(error.phase) || null,
  };
}

/**
 * Waits for a deployment and prints one JSON result: { ok, deploymentId,
 * projectId, status, url, error }. Exit code 6 when it failed, 9 when the
 * wait timed out.
 */
export async function reportDeploymentJSON(pxxl: Pxxl, started: Record<string, unknown>, wait: boolean) {
  const str = (value: unknown) => (typeof value === "string" ? value : "");
  const rec = (value: unknown) => (value && typeof value === "object" ? value as Record<string, unknown> : {});
  const deploymentId = str(started.deploymentId) || str(rec(started.deployment).id);
  const projectId = str(started.projectId) || str(rec(started.project).id);
  const domain = str(started.domainName) || str(rec(started.deployment).domain) || str(rec(started.project).domain);
  const url = domain ? (domain.startsWith("http") ? domain : `https://${domain}`) : null;
  if (!wait || !deploymentId) {
    process.stdout.write(`${JSON.stringify({ ok: true, deploymentId: deploymentId || null, projectId: projectId || null, status: "queued", url, error: null }, null, 2)}\n`);
    return;
  }
  const outcome = await followDeployment(pxxl, deploymentId, { quiet: true });
  const deployment = rec(outcome.deployment);
  const finalUrl = projectUrl(deployment as Record<string, any>) || url;
  const error = outcome.ok ? null : deploymentError(deployment, deploymentId, outcome.status, Boolean(outcome.timedOut));
  process.stdout.write(`${JSON.stringify({ ok: outcome.ok, deploymentId, projectId: projectId || str(deployment.projectId) || null, status: outcome.status, url: finalUrl || null, error }, null, 2)}\n`);
  if (!outcome.ok) process.exitCode = outcome.timedOut ? EXIT.timeout : EXIT.deploymentFailed;
}
