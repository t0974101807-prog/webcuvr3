import assert from "node:assert/strict";
import { test } from "node:test";
import { testNow, testIso, testFutureIso, testPastIso } from "./testClock";

test("test clock exposes deterministic time helpers", () => {
  assert.equal(typeof testNow(), "number");
  assert.equal(typeof testIso(), "string");
  assert.ok(Math.abs(Date.parse(testFutureIso(60_000)) - testNow() - 60_000) < 100);
  assert.ok(Math.abs(testNow() - 60_000 - Date.parse(testPastIso(60_000))) < 100);
});
