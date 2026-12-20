import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mergeRunEnv, parseEnvFile, runArgv } from "../../../../dist/cli-platform.js";

const cli = new URL("../../../../dist/cli.js", import.meta.url).pathname;

test("parseEnvFile reads plain, quoted, exported and commented lines", () => {
  const env = parseEnvFile(`# comment\nA=1\nexport B="two words"\nC='x # y'\nD=plain # trailing\nE="line\\nbreak"\nbad line\n`);
  assert.deepEqual(env, { A: "1", B: "two words", C: "x # y", D: "plain", E: "line\nbreak" });
});

test("the shell wins over --env-file, which wins over Pxxl", () => {
  const env = mergeRunEnv({ A: "pxxl", B: "pxxl", C: "pxxl" }, { B: "file", C: "file" }, { C: "shell" });
  assert.equal(env.A, "pxxl");
  assert.equal(env.B, "file");
  assert.equal(env.C, "shell");
  assert.equal(env.PXXL_RUN, "1");
});

test("runArgv takes everything after -- or after the flags", () => {
  assert.deepEqual(runArgv(["--project", "p1", "--", "node", "-e", "1"]), ["node", "-e", "1"]);
  assert.deepEqual(runArgv(["--project", "p1", "-q", "node", "x.js"]), ["node", "x.js"]);
  assert.deepEqual(runArgv(["--env-file", ".env"]), []);
});

function fakeGateway(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      const body = handler(req);
      res.writeHead(body.status || 200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body.json));
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}/api/v3` }));
  });
}

test("pxxl run passes Pxxl variables to the command and returns its exit code", async () => {
  const { server, seen, url } = await fakeGateway((req) => {
    if (req.url.endsWith("/envs")) return { json: { envs: [{ key: "GREETING", value: "hello", isSecret: false }, { key: "TOKEN", value: "****", isSecret: true }] } };
    if (req.url.includes("/envs/reveal")) return { json: { key: "TOKEN", value: "s3cret" } };
    return { status: 404, json: { message: "not found" } };
  });
  try {
    const home = mkdtempSync(join(tmpdir(), "pxxl-run-"));
    const run = (extra, script) => new Promise((resolve) => {
      const child = spawnAsync(["run", "--project", "proj_1", "-q", ...extra, "--", process.execPath, "-e", script], { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: home, GREETING: undefined });
      resolve(child);
    });
    const ok = await run([], "process.stdout.write(process.env.GREETING + ':' + process.env.TOKEN); process.exit(process.env.PXXL_RUN === '1' ? 0 : 1)");
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(ok.stdout, "hello:s3cret");
    const failed = await run([], "process.exit(7)");
    assert.equal(failed.status, 7);
    const envFile = join(home, "extra.env");
    writeFileSync(envFile, "GREETING=from-file\n");
    const fromFile = await run(["--env-file", envFile], "process.stdout.write(process.env.GREETING)");
    assert.equal(fromFile.stdout, "from-file");
    assert.ok(seen.some((line) => line.includes("/cli/projects/proj_1/envs")), seen.join("\n"));
  } finally {
    server.close();
  }
});

function spawnAsync(args, env) {
  return new Promise((resolve) => {
    const merged = { ...process.env, ...env };
    for (const [key, value] of Object.entries(env)) if (value === undefined) delete merged[key];
    import("node:child_process").then(({ spawn }) => {
      const child = spawn(process.execPath, [cli, ...args], { env: merged });
      let stdout = "", stderr = "";
      child.stdout.on("data", (d) => { stdout += d; });
      child.stderr.on("data", (d) => { stderr += d; });
      child.on("exit", (status) => resolve({ status, stdout, stderr }));
    });
  });
}

test("pxxl help lists run and up", () => {
  const out = spawnSync(process.execPath, [cli, "help"], { encoding: "utf8" }).stdout;
  assert.match(out, /pxxl run/);
  assert.match(out, /pxxl up/);
  assert.match(spawnSync(process.execPath, [cli, "help", "up"], { encoding: "utf8" }).stdout, /--detach/);
});

test("pxxl up --project links the folder, uploads it, waits and prints one JSON result", async () => {
  let polls = 0;
  const names = [];
  const outcome = { status: "ready" };
  const { server, seen, url } = await fakeGateway((req) => {
    if (req.method === "GET" && req.url.startsWith("/api/v3/cli/projects/proj_1")) return { json: { project: { id: "proj_1", name: "shop", domain: "shop.pxxl.click" } } };
    if (req.method === "POST" && req.url === "/api/v3/projects/spacedrop") { req.on("data", (chunk) => { const m = /name="name"\r\n\r\n([^\r]*)/.exec(chunk.toString("latin1")); if (m) names.push(m[1]); }); }
    if (req.method === "POST" && req.url === "/api/v3/projects/spacedrop") return { status: 201, json: { success: true, projectId: "proj_1", deploymentId: "dep_1", domainName: "shop.pxxl.click" } };
    if (req.url.startsWith("/api/v3/cli/deployments/dep_1")) { polls += 1; return { json: { id: "dep_1", projectId: "proj_1", status: polls < 2 ? "building" : outcome.status, error: outcome.status === "failed" ? { code: "BUILD_FAILED", message: "npm run build exited 1", phase: "build" } : undefined } }; }
    return { status: 404, json: { message: "not found" } };
  });
  try {
    const dir = mkdtempSync(join(tmpdir(), "pxxl-up-"));
    writeFileSync(join(dir, "index.html"), "<h1>hi</h1>");
    const env = { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: dir };
    const ok = await spawnAsync(["up", "--project", "proj_1", "--json", "--dir", dir], env);
    assert.equal(ok.status, 0, ok.stderr + ok.stdout);
    const result = JSON.parse(ok.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.deploymentId, "dep_1");
    assert.match(readFileSync(join(dir, "pxxl.toml"), "utf8"), /proj_1/);
    assert.ok(seen.includes("POST /api/v3/projects/spacedrop"), seen.join("\n"));

    polls = 0; outcome.status = "failed";
    const failed = await spawnAsync(["up", "--json", "--dir", dir], env);
    assert.equal(failed.status, 6, failed.stderr + failed.stdout);
    assert.equal(JSON.parse(failed.stdout).error.code, "BUILD_FAILED");

    const fresh = mkdtempSync(join(tmpdir(), "My Shop_"));
    writeFileSync(join(fresh, "index.html"), "<h1>new</h1>");
    const created = await spawnAsync(["up", "--detach", "--json", "--dir", fresh], env);
    assert.equal(created.status, 0, created.stderr + created.stdout);
    assert.match(names.at(-1) || "", /^my-shop-/);

    const detached = await spawnAsync(["up", "--detach", "--json", "--dir", dir], env);
    assert.equal(detached.status, 0);
    assert.equal(JSON.parse(detached.stdout).status, "queued");
  } finally {
    server.close();
  }
});
