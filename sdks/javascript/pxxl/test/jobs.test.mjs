import assert from "node:assert/strict";
import test from "node:test";
import { Pxxl } from "../../../../dist/index.js";
import { jobCommandFromArgs, jobTimeoutSeconds } from "../../../../dist/cli-jobs.js";

function recording() {
  const calls = [];
  const pxxl = new Pxxl({
    apiKey: "pxxl_test",
    fetchImpl: async (url, init = {}) => {
      calls.push({ url: String(url).replace("https://server.pxxl.app/api/v3", ""), method: init.method || "GET", body: init.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  return { pxxl, calls };
}

test("jobs use the CLI's project routes", async () => {
  const { pxxl, calls } = recording();
  await pxxl.runProjectJob("proj_1", { command: "npm run migrate", timeoutSeconds: 900 });
  await pxxl.projectJobs("proj_1", { limit: 5 });
  await pxxl.projectJobLogs("proj_1", "job_1", 40);
  await pxxl.cancelProjectJob("proj_1", "job_1");
  assert.deepEqual(calls.map((call) => `${call.method} ${call.url}`), [
    "POST /cli/projects/proj_1/jobs",
    "GET /cli/projects/proj_1/jobs?limit=5",
    "GET /cli/projects/proj_1/jobs/job_1/logs?after=40",
    "POST /cli/projects/proj_1/jobs/job_1/cancel",
  ]);
  assert.deepEqual(calls[0].body, { command: "npm run migrate", timeoutSeconds: 900 });
});

test("run takes the command from its arguments or after --", () => {
  assert.equal(jobCommandFromArgs(["npm run migrate", "--timeout", "15m", "--detach"]), "npm run migrate");
  assert.equal(jobCommandFromArgs(["--project", "p1", "--", "node", "scripts/seed.js", "--force"]), "node scripts/seed.js --force");
});

test("timeouts accept seconds and durations", () => {
  assert.equal(jobTimeoutSeconds(undefined), undefined);
  assert.equal(jobTimeoutSeconds("90"), 90);
  assert.equal(jobTimeoutSeconds("15m"), 900);
  assert.equal(jobTimeoutSeconds("1h"), 3600);
  assert.throws(() => jobTimeoutSeconds("soon"));
});

test("pxxl jobs run is the cloud job; pxxl run stays the local command with project variables", async () => {
  const { spawnSync } = await import("node:child_process");
  const cliPath = new URL("../../../../dist/cli.js", import.meta.url).pathname;
  const help = spawnSync(process.execPath, [cliPath, "help"], { encoding: "utf8" }).stdout;
  assert.match(help, /pxxl jobs run "<command>"/);
  assert.match(help, /pxxl run.*Run any command with the project's env vars/);
  assert.match(spawnSync(process.execPath, [cliPath, "help", "run"], { encoding: "utf8" }).stdout, /--env-file/);
});
