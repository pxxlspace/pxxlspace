import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkHookUrl, crc32, hookError, finished, isSecretFile, statusOf, liveUrl, listFiles, projectIdFromToml, run, succeeded, zipFiles } from "./index.mjs";

test("projectIdFromToml reads the top-level id or [project] id", () => {
  assert.equal(projectIdFromToml('name = "x"\nprojectId = "proj_1" # linked\n[build]\ncommand = "npm run build"'), "proj_1");
  assert.equal(projectIdFromToml('[project]\nid = "proj_2"'), "proj_2");
  assert.equal(projectIdFromToml('[build]\nprojectId = "nope"'), "");
});

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("zipFiles writes an archive unzip can read", () => {
  const dir = mkdtempSync(join(tmpdir(), "pxxl-zip-"));
  const big = Buffer.from("hello ".repeat(5000));
  const zip = zipFiles([{ name: "index.html", data: Buffer.from("<h1>hi</h1>") }, { name: "src/app.js", data: big }]);
  writeFileSync(join(dir, "a.zip"), zip);
  const out = join(dir, "out");
  execFileSync("unzip", ["-q", join(dir, "a.zip"), "-d", out]);
  assert.equal(readFileSync(join(out, "index.html"), "utf8"), "<h1>hi</h1>");
  assert.deepEqual(readFileSync(join(out, "src/app.js")), big);
});

test("listFiles skips node_modules and .git outside a repo", () => {
  const dir = mkdtempSync(join(tmpdir(), "pxxl-ls-"));
  mkdirSync(join(dir, "node_modules/x"), { recursive: true });
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "node_modules/x/i.js"), "x");
  writeFileSync(join(dir, "src/a.js"), "a");
  writeFileSync(join(dir, "package.json"), "{}");
  assert.deepEqual(listFiles(dir).sort(), ["package.json", "src/a.js"]);
});

test("listFiles follows .gitignore in a repo", () => {
  const dir = mkdtempSync(join(tmpdir(), "pxxl-git-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  writeFileSync(join(dir, ".gitignore"), "secret.env\n");
  writeFileSync(join(dir, "secret.env"), "X=1");
  writeFileSync(join(dir, "app.js"), "1");
  assert.deepEqual(listFiles(dir).sort(), [".gitignore", "app.js"]);
});

test("status helpers", () => {
  assert.equal(finished("building"), false);
  assert.equal(finished("queued"), false);
  assert.equal(finished("ready"), true);
  assert.equal(finished("failed"), true);
  assert.equal(succeeded("ready"), true);
  assert.equal(succeeded("failed"), false);
  assert.equal(liveUrl({ project: { domain: "a.pxxl.click" } }), "https://a.pxxl.click");
});

function fakeApi(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = url.replace("https://api.test/api/v3", "");
    calls.push({ method: init.method || "GET", path, headers: init.headers, body: init.body });
    const handler = routes.find(([method, pattern]) => method === (init.method || "GET") && pattern.test(path));
    if (!handler) return new Response(JSON.stringify({ message: "not found" }), { status: 404 });
    const [status, body] = handler[2](calls.length);
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetchImpl };
}

function env(extra) {
  const dir = mkdtempSync(join(tmpdir(), "pxxl-act-"));
  writeFileSync(join(dir, "index.html"), "<h1>x</h1>");
  const outputs = join(dir, "out.txt");
  const summaryFile = join(dir, "summary.md");
  writeFileSync(outputs, ""); writeFileSync(summaryFile, "");
  return { dir, outputs, summaryFile, env: { INPUT_TOKEN: "pxxl_secret", "INPUT_API-URL": "https://api.test/api/v3", "INPUT_WORKING-DIRECTORY": dir, GITHUB_OUTPUT: outputs, GITHUB_STEP_SUMMARY: summaryFile, GITHUB_SHA: "a".repeat(40), GITHUB_REPOSITORY: "acme/shop", PXXL_ACTION_POLL_MS: "1", ...extra } };
}

test("auto mode rebuilds a Git project at this commit and waits until it's live", async () => {
  let polls = 0;
  const { calls, fetchImpl } = fakeApi([
    ["GET", /^\/cli\/projects\/proj_1$/, () => [200, { project: { id: "proj_1", name: "shop", githubUrl: "https://github.com/acme/shop", domain: "shop.pxxl.click" } }]],
    ["POST", /^\/cli\/projects\/proj_1\/redeploy$/, () => [201, { success: true, deploymentId: "dep_1" }]],
    ["GET", /^\/cli\/deployments\/dep_1$/, () => { polls += 1; return [200, { id: "dep_1", status: polls < 3 ? "building" : "ready" }]; }],
  ]);
  const ctx = env({ "INPUT_PROJECT-ID": "proj_1" });
  const result = await run({ env: ctx.env, fetchImpl });
  assert.equal(result.status, "ready");
  assert.equal(result.url, "https://shop.pxxl.click");
  const redeploy = calls.find((call) => call.method === "POST");
  assert.equal(JSON.parse(redeploy.body).commitSha, "a".repeat(40));
  assert.equal(redeploy.headers.Authorization, "Bearer pxxl_secret");
  const out = readFileSync(ctx.outputs, "utf8");
  assert.match(out, /deployment-id<<__PXXL__\ndep_1/);
  assert.match(out, /url<<__PXXL__\nhttps:\/\/shop.pxxl.click/);
  assert.match(readFileSync(ctx.summaryFile, "utf8"), /Deployed to Pxxl/);
});

test("a project from another repo is rebuilt without forcing this commit", async () => {
  const { calls, fetchImpl } = fakeApi([
    ["GET", /^\/cli\/projects\/proj_1$/, () => [200, { project: { id: "proj_1", githubUrl: "https://github.com/acme/other" } }]],
    ["POST", /redeploy$/, () => [201, { deploymentId: "dep_1" }]],
  ]);
  await run({ env: env({ "INPUT_PROJECT-ID": "proj_1", INPUT_WAIT: "false" }).env, fetchImpl });
  assert.equal(JSON.parse(calls.find((call) => call.method === "POST").body).commitSha, undefined);
});

test("upload mode zips the folder, reads pxxl.toml and fails the step on a failed build", async () => {
  const { calls, fetchImpl } = fakeApi([
    ["GET", /^\/cli\/projects\/proj_9$/, () => [200, { project: { id: "proj_9", name: "site" } }]],
    ["POST", /^\/projects\/spacedrop$/, () => [201, { deploymentId: "dep_9", domainName: "site.pxxl.click" }]],
    ["GET", /^\/cli\/deployments\/dep_9$/, () => [200, { id: "dep_9", status: "failed", error: { code: "BUILD_FAILED", message: "npm run build exited 1", hint: "Run the build locally." } }]],
  ]);
  const ctx = env({});
  writeFileSync(join(ctx.dir, "pxxl.toml"), 'projectId = "proj_9"\n');
  await assert.rejects(run({ env: ctx.env, fetchImpl }), /BUILD_FAILED[\s\S]*Hint: Run the build locally/);
  const upload = calls.find((call) => call.method === "POST");
  assert.equal(upload.path, "/projects/spacedrop");
  assert.equal(upload.body.get("projectId"), "proj_9");
  assert.equal(upload.body.get("deploymentSource"), "github-action");
  const zip = Buffer.from(await upload.body.get("file").arrayBuffer());
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.match(readFileSync(ctx.summaryFile, "utf8"), /deployment failed[\s\S]*BUILD_FAILED/);
});

test("clear errors for a missing token, project or bad mode", async () => {
  await assert.rejects(run({ env: env({ INPUT_TOKEN: "" }).env }), /Pass token/);
  await assert.rejects(run({ env: env({}).env }), /No project/);
  await assert.rejects(run({ env: env({ "INPUT_PROJECT-ID": "p", INPUT_MODE: "yolo" }).env }), /mode must be/);
});

test("wait: false returns once the deployment starts", async () => {
  const { fetchImpl } = fakeApi([
    ["GET", /^\/cli\/projects\/p$/, () => [200, { project: { id: "p", githubUrl: "https://github.com/acme/shop" } }]],
    ["POST", /redeploy$/, () => [201, { deploymentId: "d" }]],
  ]);
  const ctx = env({ "INPUT_PROJECT-ID": "p", INPUT_WAIT: "false" });
  assert.deepEqual(await run({ env: ctx.env, fetchImpl }), { deploymentId: "d", status: "queued" });
  assert.match(readFileSync(ctx.outputs, "utf8"), /status<<__PXXL__\nqueued/);
});

test("env files with secrets are never uploaded", () => {
  for (const name of [".env", ".env.local", "apps/web/.env.production"]) assert.equal(isSecretFile(name), true, name);
  for (const name of [".env.example", ".env.sample", "env.ts", "src/.envrc.md"]) assert.equal(isSecretFile(name), false, name);
  const dir = mkdtempSync(join(tmpdir(), "pxxl-env-"));
  writeFileSync(join(dir, ".env"), "X=1");
  writeFileSync(join(dir, ".env.example"), "X=");
  writeFileSync(join(dir, "a.js"), "1");
  assert.deepEqual(listFiles(dir).sort(), [".env.example", "a.js"]);
});

test("statusOf reads the Gateway's deploymentStatus and buildStatus", () => {
  assert.equal(statusOf({ buildStatus: "queued", deploymentStatus: "queued" }), "queued");
  assert.equal(statusOf({ buildStatus: "success", deploymentStatus: "ready" }), "ready");
  assert.equal(statusOf({ buildStatus: "failed", deploymentStatus: "queued" }), "failed");
  assert.equal(statusOf({ status: "Live" }), "live");
});

test("a deploy hook starts the deployment without a token", async () => {
  const { calls, fetchImpl } = fakeApi([["POST", /^\/deploy-hooks\/pdh_abc$/, () => [201, { deploymentId: "dep_h" }]]]);
  const ctx = env({ INPUT_TOKEN: "", "INPUT_DEPLOY-HOOK": "https://api.test/api/v3/deploy-hooks/pdh_abc" });
  assert.deepEqual(await run({ env: ctx.env, fetchImpl }), { deploymentId: "dep_h", status: "queued" });
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.match(readFileSync(ctx.outputs, "utf8"), /deployment-id<<__PXXL__\ndep_h/);
});

test("a deploy hook with a token waits for the result", async () => {
  const { fetchImpl } = fakeApi([
    ["POST", /^\/deploy-hooks\/pdh_abc$/, () => [201, { deploymentId: "dep_h" }]],
    ["GET", /^\/cli\/deployments\/dep_h$/, () => [200, { buildStatus: "success", deploymentStatus: "ready", url: "https://a.pxxl.click" }]],
  ]);
  const result = await run({ env: env({ "INPUT_DEPLOY-HOOK": "https://api.test/api/v3/deploy-hooks/pdh_abc" }).env, fetchImpl });
  assert.equal(result.status, "ready");
  assert.equal(result.url, "https://a.pxxl.click");
});

test("deploy hook URLs must be Pxxl deploy hooks", async () => {
  assert.throws(() => checkHookUrl("https://evil.example/api/v3/deploy-hooks/pdh_x", "https://server.pxxl.app/api/v3"), /must be a Pxxl deploy hook/);
  assert.throws(() => checkHookUrl("https://server.pxxl.app/api/v3/projects", "https://server.pxxl.app/api/v3"), /must be a Pxxl deploy hook/);
  assert.ok(checkHookUrl("https://server.pxxl.app/api/v3/deploy-hooks/pdh_x", "https://server.pxxl.app/api/v3"));
  const { fetchImpl } = fakeApi([["POST", /deploy-hooks/, () => [404, { message: "not found" }]]]);
  await assert.rejects(run({ env: env({ INPUT_TOKEN: "", "INPUT_DEPLOY-HOOK": "https://api.test/api/v3/deploy-hooks/pdh_gone" }).env, fetchImpl }), /revoked/);
});

test("deploy hook: a duplicate of a just-queued commit follows that deployment", async () => {
  const { fetchImpl } = fakeApi([
    ["POST", /^\/deploy-hooks\/pdh_abc$/, () => [409, { code: "DEPLOYMENT_DUPLICATE_RATE_LIMITED", message: "queued moments ago", deploymentId: "dep_dup" }]],
    ["GET", /^\/cli\/deployments\/dep_dup$/, () => [200, { buildStatus: "success", deploymentStatus: "ready", url: "https://x.pxxl.click" }]],
  ]);
  const result = await run({ env: env({ "INPUT_DEPLOY-HOOK": "https://api.test/api/v3/deploy-hooks/pdh_abc" }).env, fetchImpl });
  assert.equal(result.deploymentId, "dep_dup");
  assert.equal(result.status, "ready");
});

test("deploy hook: refusals say what to do", async () => {
  assert.match(hookError(409, { code: "DEPLOY_HOOK_BRANCH_UNRESOLVED" }).message, /branch/);
  assert.match(hookError(402, { message: "Upgrade" }).message, /Billing/);
  assert.match(hookError(403, {}).message, /not active/);
  assert.match(hookError(429, {}).message, /30 a minute/);
  assert.equal(hookError(429, {}).hook, true);
  const { fetchImpl } = fakeApi([["POST", /deploy-hooks/, () => [409, { code: "DEPLOYMENT_DUPLICATE_RATE_LIMITED" }]]]);
  await assert.rejects(run({ env: env({ INPUT_TOKEN: "", "INPUT_DEPLOY-HOOK": "https://api.test/api/v3/deploy-hooks/pdh_x" }).env, fetchImpl }), (e) => e.status === 409);
});
