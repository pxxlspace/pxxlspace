// Deploy to Pxxl: a GitHub Action with no dependencies (Node 20+).
// Docs: https://docs.pxxl.app/integrations/github-actions
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { deflateRawSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const USER_AGENT = "pxxl-deploy-action/1";
const MAX_UPLOAD = 100 * 1024 * 1024;
const SKIP_DIRS = new Set([".git", "node_modules", ".next/cache", ".pxxl", ".turbo", ".vercel"]);

// ---------- inputs and outputs ----------

export function input(name, env = process.env) {
  return String(env[`INPUT_${name.replace(/ /g, "_").toUpperCase()}`] ?? "").trim();
}

let currentEnv = process.env;

function setOutput(name, value) {
  const file = currentEnv.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${name}<<__PXXL__\n${value ?? ""}\n__PXXL__\n`);
}

function summary(markdown) {
  const file = currentEnv.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${markdown}\n`);
}

const log = (line) => process.stdout.write(`${line}\n`);
const mask = (secret) => { if (secret) log(`::add-mask::${secret}`); };

// ---------- pxxl.toml ----------

/** Reads projectId from pxxl.toml (top level, or [project] id). */
export function projectIdFromToml(text) {
  let section = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) { section = header[1].trim(); continue; }
    const pair = /^([A-Za-z_][\w-]*)\s*=\s*"([^"]*)"$/.exec(line);
    if (!pair) continue;
    if (section === "" && (pair[1] === "projectId" || pair[1] === "project_id")) return pair[2];
    if (section === "project" && pair[1] === "id") return pair[2];
  }
  return "";
}

// ---------- archive ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A minimal zip (deflate) writer: enough for a source upload. */
export function zipFiles(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name.split(sep).join("/"), "utf8");
    const compressed = deflateRawSync(data);
    const useDeflate = compressed.length < data.length;
    const body = useDeflate ? compressed : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt32LE(0, 10); // time/date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(0, 30); // extra, comment
    central.writeUInt32LE(0, 34); // disk, internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

/** Local env files (.env, .env.local, ...) hold secrets: never upload them. Examples are fine. */
export function isSecretFile(file) {
  const base = file.split(/[\\/]/).pop() || "";
  return /^\.env(\..+)?$/i.test(base) && !/\.(example|sample|template|defaults)$/i.test(base);
}

/** Files to upload: git's view (tracked + untracked, minus .gitignore) when it's a repo, else a walk. */
export function listFiles(dir) {
  try {
    const out = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: dir, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
    const files = out.toString("utf8").split("\0").filter(Boolean).filter((file) => existsSync(join(dir, file)) && statSync(join(dir, file)).isFile());
    if (files.length) return files.filter((file) => !file.split("/").some((part) => SKIP_DIRS.has(part)) && !isSecretFile(file));
  } catch { /* not a git repo */ }
  const files = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(join(current, entry.name)); continue; }
      if (entry.isFile() && !isSecretFile(entry.name)) files.push(relative(dir, join(current, entry.name)));
    }
  };
  walk(dir);
  return files;
}

// ---------- API ----------

export class PxxlError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body || {}; }
}

export function client(apiUrl, token, fetchImpl = fetch) {
  const base = apiUrl.replace(/\/+$/, "");
  return async function request(path, init = {}) {
    const headers = { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT, ...(init.headers || {}) };
    let response;
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await fetchImpl(`${base}${path}`, { ...init, headers });
      } catch (error) {
        if (attempt < 2) { await sleep(2000 * (attempt + 1)); continue; }
        throw new PxxlError(`Could not reach Pxxl: ${error.message}`, 0);
      }
      if ((response.status === 429 || response.status >= 502) && attempt < 2 && init.method !== "POST") { await sleep(3000 * (attempt + 1)); continue; }
      break;
    }
    const text = await response.text();
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch { body = { message: text.slice(0, 300) }; }
    if (!response.ok) throw new PxxlError(String(body.message || body.error || `Pxxl answered ${response.status}`), response.status, body);
    return body;
  };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function deploymentOf(body) {
  return body?.deployment || body?.data?.deployment || body?.data || body;
}

export function projectOf(body) {
  return body?.project || body?.data?.project || body?.data || body;
}

export function statusOf(deployment) {
  const pick = (value) => String(value || "").toLowerCase();
  const build = pick(deployment?.buildStatus);
  // A failed or cancelled build is final even while deploymentStatus still says queued.
  if (/(fail|error|cancel|timeout)/.test(build)) return build;
  return pick(deployment?.status || deployment?.state || deployment?.deploymentStatus || build);
}

/** True once a deployment won't change any more. */
export function finished(status) {
  return /(success|ready|deployed|live|completed|running|fail|error|cancel|timeout|crash|stopped)/.test(status) && !/(build|queue|pending|progress)/.test(status);
}

export function succeeded(status) {
  return /(success|ready|deployed|live|completed|running)/.test(status);
}

export function liveUrl(deployment, fallback = "") {
  const candidates = [deployment?.url, deployment?.liveUrl, deployment?.domain, deployment?.project?.domain, deployment?.project?.url, fallback];
  const value = candidates.find((candidate) => typeof candidate === "string" && candidate);
  if (!value) return "";
  return value.startsWith("http") ? value : `https://${value}`;
}

function sameRepo(projectRepo, workflowRepo) {
  if (!projectRepo || !workflowRepo) return false;
  const normalized = String(projectRepo).toLowerCase().replace(/\.git$/, "").replace(/\/+$/, "");
  return normalized.endsWith(`/${workflowRepo.toLowerCase()}`) || normalized === workflowRepo.toLowerCase();
}

// ---------- main ----------

export async function run({ env = process.env, fetchImpl = fetch } = {}) {
  currentEnv = env;
  const token = input("token", env);
  const hook = input("deploy-hook", env);
  if (!token && !hook) throw new PxxlError("Pass token (a Pxxl API key or agent token) or deploy-hook (a project's deploy hook URL), from a repository secret.", 0);
  mask(token);
  mask(hook);
  if (hook) return runHook({ env, fetchImpl, hook, token });
  const dir = resolve(env.GITHUB_WORKSPACE || process.cwd(), input("working-directory", env) || ".");
  const tomlPath = join(dir, "pxxl.toml");
  const projectId = input("project-id", env) || (existsSync(tomlPath) ? projectIdFromToml(readFileSync(tomlPath, "utf8")) : "");
  if (!projectId) throw new PxxlError("No project. Set project-id, or link the folder with `pxxl link` and commit pxxl.toml.", 0);
  const mode = (input("mode", env) || "auto").toLowerCase();
  if (!["auto", "redeploy", "upload"].includes(mode)) throw new PxxlError(`mode must be auto, redeploy or upload, not ${mode}.`, 0);
  const wait = (input("wait", env) || "true").toLowerCase() !== "false";
  const timeoutMs = Math.max(1, Number(input("timeout-minutes", env) || 30)) * 60_000;
  const api = client(input("api-url", env) || "https://server.pxxl.app/api/v3", token, fetchImpl);
  const sha = env.GITHUB_SHA || "";
  const message = input("message", env) || (sha ? `GitHub Actions: ${env.GITHUB_WORKFLOW || "deploy"} @ ${sha.slice(0, 7)}` : "GitHub Actions deploy");

  const project = projectOf(await api(`/cli/projects/${encodeURIComponent(projectId)}`));
  const repo = project?.githubUrl || project?.github_url || project?.repository || "";
  const useGit = mode === "redeploy" || (mode === "auto" && Boolean(repo));
  log(`Deploying ${project?.name || projectId} (${useGit ? "rebuild from Git" : "upload"})`);

  let started;
  if (useGit) {
    const body = { commitMessage: message };
    if (sha && sameRepo(repo, env.GITHUB_REPOSITORY)) body.commitSha = sha;
    started = await api(`/cli/projects/${encodeURIComponent(projectId)}/redeploy`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } else {
    const files = listFiles(dir);
    if (!files.length) throw new PxxlError(`Nothing to upload in ${dir}.`, 0);
    const archive = zipFiles(files.map((name) => ({ name, data: readFileSync(join(dir, name)) })));
    if (archive.length > MAX_UPLOAD) throw new PxxlError(`The upload is ${(archive.length / 1048576).toFixed(1)} MB; the limit is 100 MB. Add build output or large files to .gitignore, or deploy from Git.`, 0);
    log(`Uploading ${files.length} files (${(archive.length / 1024).toFixed(0)} KB)`);
    const form = new FormData();
    form.append("file", new Blob([archive]), "pxxl-source.zip");
    form.append("projectId", projectId);
    form.append("environment", "production");
    form.append("sourceShape", "clideploy");
    form.append("deploymentSource", "github-action");
    form.append("commitMessage", message);
    started = await api("/projects/spacedrop", { method: "POST", body: form });
  }
  const deploymentId = String(started.deploymentId || deploymentOf(started)?.id || "");
  setOutput("project-id", projectId);
  setOutput("deployment-id", deploymentId);
  const fallbackUrl = started.domainName || project?.domain || "";
  if (!deploymentId) throw new PxxlError(String(started.message || "Pxxl did not return a deployment."), 0, started);
  log(`Deployment ${deploymentId} started`);

  if (!wait) {
    setOutput("status", "queued");
    setOutput("url", liveUrl({}, fallbackUrl));
    summary(`### Pxxl deployment started\n\n| | |\n| --- | --- |\n| Project | ${project?.name || projectId} |\n| Deployment | \`${deploymentId}\` |`);
    return { deploymentId, status: "queued" };
  }

  const startedAt = Date.now();
  let deployment = {};
  let status = "";
  let last = "";
  while (Date.now() - startedAt < timeoutMs) {
    deployment = deploymentOf(await api(`/cli/deployments/${encodeURIComponent(deploymentId)}`));
    status = statusOf(deployment);
    if (status !== last) { log(`Status: ${status || "unknown"}`); last = status; }
    if (finished(status)) break;
    await sleep(Number(env.PXXL_ACTION_POLL_MS || 5000));
  }
  const url = liveUrl(deployment, fallbackUrl);
  setOutput("status", status || "unknown");
  setOutput("url", url);
  if (!finished(status)) {
    summary(`### Pxxl deployment still running\n\nStopped waiting after ${timeoutMs / 60000} minutes. Deployment \`${deploymentId}\`.`);
    throw new PxxlError(`Stopped waiting after ${timeoutMs / 60000} minutes; the deployment may still finish.`, 0, { code: "DEPLOY_WAIT_TIMEOUT", deploymentId });
  }
  if (!succeeded(status)) {
    const error = deployment.error || {};
    const lines = [`### Pxxl deployment failed`, "", `| | |`, `| --- | --- |`, `| Project | ${project?.name || projectId} |`, `| Deployment | \`${deploymentId}\` |`, `| Status | ${status} |`];
    if (error.code) lines.push(`| Error | \`${error.code}\` |`);
    if (error.message) lines.push("", "```", String(error.message).slice(0, 1500), "```");
    if (error.hint) lines.push("", `**Fix:** ${error.hint}`);
    summary(lines.join("\n"));
    throw new PxxlError(`Deployment ${status}${error.code ? ` (${error.code})` : ""}: ${error.message || "see the build logs on Pxxl"}${error.hint ? `\nHint: ${error.hint}` : ""}`, 0, { code: error.code || "DEPLOY_FAILED", deploymentId });
  }
  summary(`### Deployed to Pxxl\n\n| | |\n| --- | --- |\n| Project | ${project?.name || projectId} |\n| Deployment | \`${deploymentId}\` |\n| URL | ${url || "-"} |`);
  log(`Live${url ? ` at ${url}` : ""}`);
  return { deploymentId, status, url };
}

/** A deploy hook URL must be a Pxxl deploy hook, so the secret never goes elsewhere. */
export function checkHookUrl(hook, apiUrl) {
  let url;
  try { url = new URL(hook); } catch { throw new PxxlError("deploy-hook must be the full URL from the project's Deploy hooks settings.", 0); }
  const api = new URL(apiUrl);
  const pxxlHost = url.protocol === "https:" && (url.hostname === "pxxl.app" || url.hostname.endsWith(".pxxl.app"));
  if (!(pxxlHost || url.origin === api.origin) || !/\/deploy-hooks\/pdh_[A-Za-z0-9_-]+$/.test(url.pathname)) {
    throw new PxxlError("deploy-hook must be a Pxxl deploy hook URL (https://…pxxl.app/api/v3/deploy-hooks/pdh_…).", 0);
  }
  return url.toString();
}

async function runHook({ env, fetchImpl, hook, token }) {
  const apiUrl = input("api-url", env) || "https://server.pxxl.app/api/v3";
  const url = checkHookUrl(hook, apiUrl);
  const response = await fetchImpl(url, { method: "POST", headers: { "User-Agent": USER_AGENT } });
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  const duplicate = response.status === 409 && body.code === "DEPLOYMENT_DUPLICATE_RATE_LIMITED" && body.deploymentId;
  if (!response.ok && !duplicate) throw hookError(response.status, body);
  const deploymentId = String(body.deploymentId || "");
  setOutput("deployment-id", deploymentId);
  log(duplicate ? `This commit was queued moments ago; following deployment ${deploymentId}` : `Deployment ${deploymentId || "(no id)"} started by the deploy hook`);
  const wait = (input("wait", env) || "true").toLowerCase() !== "false";
  if (!token || !wait || !deploymentId) {
    setOutput("status", "queued");
    summary(`### Pxxl deployment started\n\nDeploy hook started deployment \`${deploymentId}\`.${token ? "" : " Add token to wait for the result."}`);
    return { deploymentId, status: "queued" };
  }
  const api = client(apiUrl, token, fetchImpl);
  const timeoutMs = Math.max(1, Number(input("timeout-minutes", env) || 30)) * 60_000;
  const startedAt = Date.now();
  let deployment = {};
  let status = "";
  while (Date.now() - startedAt < timeoutMs) {
    deployment = deploymentOf(await api(`/cli/deployments/${encodeURIComponent(deploymentId)}`));
    status = statusOf(deployment);
    if (finished(status)) break;
    await sleep(Number(env.PXXL_ACTION_POLL_MS || 5000));
  }
  const live = liveUrl(deployment);
  setOutput("status", status || "unknown");
  setOutput("url", live);
  if (!finished(status)) throw new PxxlError(`Stopped waiting after ${timeoutMs / 60000} minutes; the deployment may still finish.`, 0);
  if (!succeeded(status)) {
    const error = deployment.error || {};
    summary(`### Pxxl deployment failed\n\nDeployment \`${deploymentId}\`: ${status}${error.code ? ` (\`${error.code}\`)` : ""}`);
    throw new PxxlError(`Deployment ${status}${error.code ? ` (${error.code})` : ""}: ${error.message || "see the build logs on Pxxl"}${error.hint ? `\nHint: ${error.hint}` : ""}`, 0);
  }
  summary(`### Deployed to Pxxl\n\nDeployment \`${deploymentId}\` is live${live ? ` at ${live}` : ""}.`);
  return { deploymentId, status, url: live };
}

/** The deploy hook's refusals, in words that say what to do. */
export function hookError(status, body = {}) {
  const error = hookErrorOf(status, body);
  error.hook = true;
  return error;
}

function hookErrorOf(status, body) {
  const message = String(body.message || "");
  if (status === 404) return new PxxlError("This deploy hook doesn't exist or was revoked. Create a new one in the project's settings.", 404, body);
  if (status === 409 && body.code === "DEPLOY_HOOK_BRANCH_UNRESOLVED") return new PxxlError(`The deploy hook could not find its branch${message ? `: ${message}` : ""}. Check the hook's branch in the project's settings.`, 409, body);
  if (status === 402) return new PxxlError(`Pxxl did not start the deployment: ${message || "a plan or billing limit was reached"}. Check Billing on Pxxl.`, 402, body);
  if (status === 403) return new PxxlError(`Pxxl did not start the deployment: ${message || "the project is not active"}. Resume the project on Pxxl, then re-run the job.`, 403, body);
  if (status === 429) return new PxxlError("The deploy hook was called too often (30 a minute). Wait a minute and re-run the job.", 429, body);
  return new PxxlError(message || `The deploy hook answered ${status}`, status, body);
}

function hintFor(error) {
  if (error.hook) return ""; // hook errors already say what to do; the token hints don't apply
  if (error.status === 401) return "The token is invalid or expired. Create a new one in Settings > Developer > API keys.";
  if (error.status === 403) return "The token can't deploy this project. Use an agent token for this project, or a key with deploy access.";
  if (error.status === 402) return "Deploying with an API key needs a paid plan (Plus or above).";
  if (error.status === 404) return "Project not found. Check project-id, and that the token's account can see it.";
  if (error.status === 429) return "Rate limited. Wait a minute and re-run the job.";
  return "";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((error) => {
    const hint = error instanceof PxxlError ? hintFor(error) : "";
    process.stdout.write(`::error title=Pxxl deploy failed::${String(error.message).replace(/\r?\n/g, "%0A")}${hint ? `%0A${hint}` : ""}\n`);
    process.exitCode = 1;
  });
}
