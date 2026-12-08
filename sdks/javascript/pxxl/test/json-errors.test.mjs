import assert from "node:assert/strict";
import test from "node:test";
import { CliError, EXIT, deploymentError, describeError } from "../../../../dist/cli-json.js";
import { PxxlAPIError } from "../../../../dist/index.js";

test("API errors map to the stable schema and exit codes", () => {
  const forbidden = describeError(new PxxlAPIError("This API key's scopes do not allow this", 403, { code: "API_KEY_SCOPE_FORBIDDEN", hint: "Create a key", docsUrl: "https://docs.pxxl.app/account/settings#api-keys" }));
  assert.equal(forbidden.exitCode, EXIT.forbidden);
  assert.deepEqual(Object.keys(forbidden.body).sort(), ["code", "deploymentId", "docsUrl", "hint", "message", "phase", "status"]);
  assert.equal(forbidden.body.code, "API_KEY_SCOPE_FORBIDDEN");
  assert.equal(forbidden.body.docsUrl, "https://docs.pxxl.app/account/settings#api-keys");
  assert.equal(describeError(new PxxlAPIError("expired", 401, { code: "API_KEY_EXPIRED" })).exitCode, EXIT.auth);
  assert.equal(describeError(new PxxlAPIError("nope", 404, {})).body.code, "NOT_FOUND");
  assert.equal(describeError(new PxxlAPIError("offline", 0, {})).exitCode, EXIT.unavailable);
  assert.equal(describeError(new PxxlAPIError("slow down", 429, {})).exitCode, EXIT.rateLimited);
  assert.equal(describeError(new PxxlAPIError("upgrade", 402, {})).exitCode, EXIT.planLimit);
});

test("usage and CLI errors", () => {
  assert.equal(describeError(new Error("Missing project id")).exitCode, EXIT.usage);
  const custom = describeError(new CliError("boom", "DEPLOY_FAILED", EXIT.deploymentFailed, { deploymentId: "dep_1", phase: "build" }));
  assert.equal(custom.exitCode, 6);
  assert.equal(custom.body.deploymentId, "dep_1");
  assert.match(custom.body.docsUrl, /cli\/errors#deploy-failed$/);
});

test("deployment errors keep the Gateway's structured error", () => {
  const body = deploymentError({ error: { code: "BUILD_FAILED", message: "error TS2304", hint: "fix", docsUrl: "https://docs.pxxl.app/cli/errors#build-failed", deploymentId: "dep_9", phase: "build" } }, "dep_9", "failed");
  assert.equal(body.code, "BUILD_FAILED");
  assert.equal(body.phase, "build");
  const fallback = deploymentError({}, "dep_8", "cancelled");
  assert.equal(fallback.code, "DEPLOYMENT_CANCELLED");
  assert.equal(fallback.deploymentId, "dep_8");
  assert.equal(deploymentError({}, "dep_7", "building", true).code, "DEPLOY_WAIT_TIMEOUT");
});
