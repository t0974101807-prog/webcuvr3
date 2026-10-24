import assert from "node:assert/strict";
import { test } from "node:test";
import { PaymentScheduleEngine } from "./payment.schedule";

const engine = new PaymentScheduleEngine();

test("payment references use the normalized case code when available", () => {
  assert.equal(engine.generatePaymentRef("HS:2026- 001", "DP", 1, "system-1"), "HS2026001-DP01");
});

test("payment references remain unique without presenting a system ID as a case code", () => {
  const first = engine.generatePaymentRef("", "DP", 1, "system-1");
  const second = engine.generatePaymentRef("", "DP", 1, "system-2");

  assert.match(first, /^CASE[A-F0-9]{12}-DP01$/);
  assert.notEqual(first, second);
});

test("payment reference generation requires a canonical case code or stable case ID", () => {
  assert.throws(() => engine.generatePaymentRef("opaque-id", "DP", 1), /stable case ID/i);
});
