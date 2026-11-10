import assert from "node:assert/strict";
import { test } from "node:test";
import { canViewSystemFinance } from "./systemAccess";

test("system finance dashboard follows internal-account and finance permission boundaries", () => {
  assert.equal(canViewSystemFinance({ role: "admin", account_type: "INTERNAL" }, { manageFinance: 0 }), true);
  assert.equal(canViewSystemFinance({ role: "accountant", account_type: "INTERNAL" }, { manageFinance: 1 }), true);
  assert.equal(canViewSystemFinance({ role: "manager", account_type: "INTERNAL" }, { manageFinance: 0 }), false);
  assert.equal(canViewSystemFinance({ role: "admin", account_type: "CUSTOMER" }, { manageFinance: 1 }), false);
  assert.equal(canViewSystemFinance({ role: "manager", account_type: "INTERNAL" }, undefined), false);
});
