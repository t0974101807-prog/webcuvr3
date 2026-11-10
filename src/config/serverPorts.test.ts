import assert from "node:assert/strict";
import test from "node:test";
import { getServerPorts } from "./serverPorts";

test("development listens on the standard local application ports", () => {
  assert.deepEqual(getServerPorts(3000, undefined, true), [3000, 3001, 5173]);
});

test("development includes the configured primary port and removes duplicates", () => {
  assert.deepEqual(getServerPorts(4319, "3001, 5173, 3001", true), [4319, 3001, 5173]);
});

test("production listens only on its configured primary port", () => {
  assert.deepEqual(getServerPorts(8443, "3000,3001,5173", false), [8443]);
});

test("invalid development port lists fail explicitly", () => {
  assert.throws(() => getServerPorts(3000, "3001,abc", true), /invalid port/);
  assert.throws(() => getServerPorts(3000, "3001,70000", true), /between 1 and 65535/);
});
