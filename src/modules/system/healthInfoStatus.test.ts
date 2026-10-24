import assert from "node:assert/strict";
import { test } from "node:test";
import { getHealthInfoStatus, isDatabaseReady } from "./healthInfoStatus";

test("database readiness distinguishes a failed query from a healthy result", () => {
  assert.equal(isDatabaseReady(() => ({ ready: 1 })), true);
  assert.equal(isDatabaseReady(() => undefined), false);
});

test("database readiness reports a query exception without returning its details", () => {
  const originalError = console.error;
  let loggedError: unknown;
  console.error = (...args: unknown[]) => {
    loggedError = args.at(-1);
  };
  try {
    assert.equal(
      isDatabaseReady(() => {
        throw new Error("database path /private/data/app.db is unavailable");
      }),
      false
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(
    loggedError instanceof Error && loggedError.message.includes("/private/data/app.db"),
    true
  );
});

test("reports database health from the readiness query result", () => {
  assert.deepEqual(
    getHealthInfoStatus(() => ({ ready: 1 }), "READY"),
    { coreStatus: "HEALTHY", aiTier: "CONFIGURED_UNVERIFIED" }
  );
  assert.deepEqual(
    getHealthInfoStatus(() => undefined, "NOT_CONFIGURED"),
    { coreStatus: "DEGRADED", aiTier: "NOT_CONFIGURED" }
  );
});

test("fails closed when the database readiness query throws", () => {
  const originalError = console.error;
  let loggedDatabaseFailure = false;
  console.error = (...args: unknown[]) => {
    loggedDatabaseFailure = args[0] === "[Health] Database readiness query failed:";
  };
  try {
    assert.deepEqual(
      getHealthInfoStatus(() => {
        throw new Error("database unavailable");
      }, "DISABLED"),
      { coreStatus: "DEGRADED", aiTier: "DISABLED" }
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(loggedDatabaseFailure, true);
});

test("does not present an AI circuit failure as a ready provider", () => {
  assert.deepEqual(
    getHealthInfoStatus(() => ({ ready: 1 }), "DEGRADED"),
    { coreStatus: "HEALTHY", aiTier: "DEGRADED" }
  );
});
