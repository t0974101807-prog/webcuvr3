import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeConsultationCallLog } from "./consultationCallLog";

test("normalizes missing caller identity fields from persisted calls", () => {
  assert.deepEqual(normalizeConsultationCallLog({
    id: "call-with-missing-caller",
    name: null,
    phone: null,
  }), {
    id: "call-with-missing-caller",
    name: "",
    phone: "",
  });
});

test("preserves populated caller identity fields", () => {
  assert.deepEqual(normalizeConsultationCallLog({
    id: "call-with-caller",
    name: "Synthetic Caller",
    phone: "0900000001",
  }), {
    id: "call-with-caller",
    name: "Synthetic Caller",
    phone: "0900000001",
  });
});
