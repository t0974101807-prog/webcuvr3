import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBytesPerSecond } from "./LanTopologyModel";

test("first SNMP sample reports no calculated traffic rate", () => {
  assert.equal(calculateBytesPerSecond(null, 100n, 1000), 0);
});

test("SNMP counter deltas are converted to bytes per second", () => {
  assert.equal(calculateBytesPerSecond(100n, 3_100n, 1500), 2000);
});

test("counter resets and invalid sample intervals do not produce spikes", () => {
  assert.equal(calculateBytesPerSecond(10_000n, 100n, 1000), 0);
  assert.equal(calculateBytesPerSecond(100n, 200n, 0), 0);
});
