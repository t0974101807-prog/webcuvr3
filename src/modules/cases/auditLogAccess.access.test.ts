import assert from "node:assert/strict";
import { test } from "node:test";
import { isInternalAccount } from "./auditLogAccess";

test("classifies account type from database data and falls back to role only when absent", () => {
  assert.equal(isInternalAccount({ role: "admin", account_type: "INTERNAL" }), true);
  assert.equal(isInternalAccount({ role: "admin", account_type: "CUSTOMER" }), false);
  assert.equal(isInternalAccount({ role: "client", account_type: "INTERNAL" }), true);
  assert.equal(isInternalAccount({ role: "admin" }), true);
  assert.equal(isInternalAccount({ role: "admin", account_type: "UNKNOWN" }), false);
  assert.equal(isInternalAccount(null), false);
});
