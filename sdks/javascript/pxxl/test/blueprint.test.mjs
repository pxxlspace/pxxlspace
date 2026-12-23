import assert from "node:assert/strict";
import test from "node:test";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatAction, gitDefaults, hasBlueprint, startedDeployments } from "../../../../dist/cli-blueprint.js";

const cli = new URL("../../../../dist/cli.js", import.meta.url).pathname;

const TOML = `[blueprint]
name = "shop"
[blueprint.databases.main]
engine = "postgres"
[blueprint.services.web]
env = { DATABASE_URL = "\${{ main.DATABASE_URL }}" }
`;

function folder(toml = TOML) {
  const dir = mkdtempSync(join(tmpdir(), "pxxl-bp-"));
  writeFileSync(join(dir, "pxxl.toml"), toml);
  return dir;
}

function fakeGateway(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = createServer((req, res) => {
      let raw = "";
      req.on("data", (d) => { raw += d; });
      req.on("end", () => {
        const body = raw ? JSON.parse(raw) : {};
        seen.push({ line: `${req.method} ${req.url}`, body });
        const out = handler(req, body);
        res.writeHead(out.status || 200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(out.json));
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}/api/v3` }));
  });
}

function run(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], { env: { ...process.env, NO_COLOR: "1", ...env } });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("exit", (status) => resolve({ status, stdout, stderr }));
  });
}

const created = {
  blueprint: "shop", changes: 3, warnings: [],
  actions: [
    { kind: "database", key: "main", action: "create", name: "shop-main", status: "done", resourceId: "db_1" },
    { kind: "service", key: "web", action: "create", name: "shop-web", status: "done", resourceId: "proj_1", deploymentId: "dep_1" },
    { kind: "env", key: "web", action: "create", keys: ["DATABASE_URL"], status: "done" },
  ],
};

test("hasBlueprint finds the section and nothing else", () => {
  assert.equal(hasBlueprint(TOML), true);
  assert.equal(hasBlueprint("[blueprint.services.web]\nport = 1\n"), true);
  assert.equal(hasBlueprint("[build]\nstart = 'x'\n# [blueprint]\n"), false);
  assert.equal(hasBlueprint("[blueprints]\n"), false);
});

test("formatAction never shows values and marks failures", () => {
  assert.match(formatAction({ kind: "env", key: "web", action: "set", keys: ["A", "B"] }), /variables of web: A, B/);
  assert.match(formatAction({ kind: "service", key: "web", action: "create", status: "failed", error: "repository not found" }), /repository not found/);
  assert.deepEqual(startedDeployments(created), [{ service: "web", deploymentId: "dep_1" }]);
});

test("gitDefaults strips credentials from the remote", async () => {
  const dir = folder();
  spawnSync("git", ["init", "-q", "-b", "trunk", dir]);
  spawnSync("git", ["-C", dir, "remote", "add", "origin", "https://user:tok@github.com/acme/shop.git"]);
  const d = await gitDefaults(dir);
  assert.equal(d.repo, "https://github.com/acme/shop.git");
  assert.ok(!d.repo.includes("tok"));
});

test("pxxl blueprint plan sends the toml and prints the diff", async () => {
  const { server, seen, url } = await fakeGateway(() => ({ json: { blueprint: "shop", changes: 2, warnings: ["service \"api\" is no longer in the blueprint"], actions: [{ kind: "database", key: "main", action: "create", name: "shop-main", detail: "postgres" }, { kind: "service", key: "web", action: "unchanged", name: "shop-web" }] } }));
  try {
    const dir = folder();
    const out = await run(["blueprint", "plan", "--dir", dir, "--repo", "github.com/acme/shop"], { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: dir });
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /\+ database main \(shop-main\)/);
    assert.match(out.stdout, /= service web/);
    assert.match(out.stdout, /no longer in the blueprint/);
    const req = seen.find((s) => s.line === "POST /api/v3/cli/blueprints/plan");
    assert.equal(req.body.toml, TOML);
    assert.equal(req.body.repo, "github.com/acme/shop");
  } finally {
    server.close();
  }
});

test("pxxl blueprint apply without --yes outside a terminal refuses", async () => {
  const { server, url } = await fakeGateway(() => ({ json: { blueprint: "shop", changes: 1, warnings: [], actions: [{ kind: "database", key: "main", action: "create" }] } }));
  try {
    const dir = folder();
    const out = await run(["blueprint", "apply", "--dir", dir], { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: dir });
    assert.equal(out.status, 2, out.stdout + out.stderr);
  } finally {
    server.close();
  }
});

test("pxxl blueprint apply --json: ok result, and a partial failure exits 1 with the failed step", async () => {
  let fail = false;
  const { server, url } = await fakeGateway((req) => {
    if (req.url !== "/api/v3/cli/blueprints/apply") return { status: 404, json: { message: "not found" } };
    if (!fail) return { json: { message: "Blueprint applied", result: created } };
    const result = { ...created, actions: [created.actions[0], { ...created.actions[1], status: "failed", error: "repository not found", deploymentId: undefined }, { ...created.actions[2], status: "skipped" }] };
    return { status: 422, json: { message: "The blueprint was applied in part.", code: "BLUEPRINT_APPLY_FAILED", result } };
  });
  try {
    const dir = folder();
    const env = { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: dir };
    const ok = await run(["blueprint", "apply", "--dir", dir, "--json"], env);
    assert.equal(ok.status, 0, ok.stderr);
    const body = JSON.parse(ok.stdout);
    assert.equal(body.ok, true);
    assert.deepEqual(body.deployments, [{ service: "web", deploymentId: "dep_1" }]);

    fail = true;
    const bad = await run(["blueprint", "apply", "--dir", dir, "--json"], env);
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    const failed = JSON.parse(bad.stdout);
    assert.equal(failed.ok, false);
    assert.equal(failed.error.code, "BLUEPRINT_APPLY_FAILED");
    assert.equal(failed.error.step.key, "web");
  } finally {
    server.close();
  }
});

test("pxxl up with a [blueprint] applies it, redeploys existing services and waits for all", async () => {
  const result = {
    blueprint: "shop", changes: 1, warnings: [],
    actions: [
      { kind: "service", key: "web", action: "create", status: "done", resourceId: "proj_1", deploymentId: "dep_1" },
      { kind: "service", key: "api", action: "unchanged", status: "done", resourceId: "proj_2" },
    ],
  };
  const { server, seen, url } = await fakeGateway((req) => {
    if (req.url === "/api/v3/cli/blueprints/apply") return { json: { message: "Blueprint applied", result } };
    if (req.url === "/api/v3/cli/projects/proj_2/redeploy") return { status: 201, json: { deploymentId: "dep_2" } };
    if (req.url.startsWith("/api/v3/cli/deployments/dep_")) return { json: { id: "x", buildStatus: "success", deploymentStatus: "ready", status: "ready" } };
    return { status: 404, json: { message: "not found" } };
  });
  try {
    const dir = folder();
    const out = await run(["up", "--json", "--dir", dir], { PXXL_API_KEY: "pxxl_test", PXXL_API_URL: url, HOME: dir });
    assert.equal(out.status, 0, out.stdout + out.stderr);
    const body = JSON.parse(out.stdout);
    assert.equal(body.ok, true);
    assert.deepEqual(body.deployments.map((d) => d.deploymentId).sort(), ["dep_1", "dep_2"]);
    const lines = seen.map((s) => s.line);
    assert.ok(lines.includes("POST /api/v3/cli/projects/proj_2/redeploy"), lines.join("\n"));
    assert.ok(!lines.some((l) => l.includes("spacedrop")), "up with a blueprint must not upload the folder");
  } finally {
    server.close();
  }
});

test("pxxl help blueprint", () => {
  const out = spawnSync(process.execPath, [cli, "help", "blueprint"], { encoding: "utf8" }).stdout;
  assert.match(out, /never deletes/);
});
