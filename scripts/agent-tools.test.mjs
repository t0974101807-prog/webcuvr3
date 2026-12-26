import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("agent tool check emits machine-readable JSON", () => {
  const result = spawnSync(process.execPath, ["scripts/agent-tools.mjs", "check", "--json"], {
    encoding: "utf8",
    env: process.env,
  });

  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "PASS");
  assert.ok(Array.isArray(report.tools));
  assert.ok(report.tools.some((tool) => tool.name === "deslop-please"));
  assert.ok(report.tools.some((tool) => tool.name === "rtk"));
  assert.ok(report.tools.some((tool) => tool.name === "graphify"));
  assert.ok(report.tools.some((tool) => tool.name === "context-mode"));
  assert.ok(report.tools.some((tool) => tool.name === "superpowers"));
});

test("agent tool check emits FAIL JSON outside an instrumented PATH", () => {
  const result = spawnSync(process.execPath, ["scripts/agent-tools.mjs", "check", "--json"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: { ...process.env, PATH: "/usr/bin:/bin" },
  });

  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "FAIL");
  assert.ok(report.tools.every((tool) => tool.status === "PASS" || tool.status === "FAIL"));
});
