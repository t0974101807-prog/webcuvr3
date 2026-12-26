import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMockDataResetRequest } from "./mockDataReset";

test("mock data reset rejects production and missing explicit confirmation", () => {
  assert.deepEqual(validateMockDataResetRequest("production", "DELETE_SEEDED_MOCK_DATA"), {
    allowed: false,
    status: 403,
    error: "Mock data reset is disabled in production.",
  });
  assert.deepEqual(validateMockDataResetRequest("test", "wrong"), {
    allowed: false,
    status: 400,
    error: "Explicit seeded-data reset confirmation is required.",
  });
  assert.deepEqual(validateMockDataResetRequest("test", "DELETE_SEEDED_MOCK_DATA"), {
    allowed: true,
  });
});
