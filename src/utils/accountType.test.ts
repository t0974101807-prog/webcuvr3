import assert from "node:assert/strict";
import { test } from "node:test";
import { getAccountType, isExternalAccount, isInternalAccount, isInternalManagementAccount } from "./accountType";

test("explicit account type takes precedence over a privileged or legacy role", () => {
  assert.equal(getAccountType({ account_type: "CUSTOMER", role: "admin" }), "CUSTOMER");
  assert.equal(getAccountType({ account_type: "PARTNER", role: "director" }), "PARTNER");
  assert.equal(getAccountType({ account_type: "INTERNAL", role: "client" }), "INTERNAL");
});

test("legacy role names classify external accounts only when account type is absent", () => {
  assert.equal(getAccountType({ role: "client" }), "CUSTOMER");
  assert.equal(getAccountType({ role: "partner" }), "PARTNER");
  assert.equal(getAccountType({ role: "staff" }), "INTERNAL");
  assert.equal(getAccountType({}), "CUSTOMER");
});

test("external account types never qualify for internal management navigation", () => {
  for (const account_type of ["CUSTOMER", "PARTNER"]) {
    const user = { account_type, role: "admin", username: "admin" };
    assert.equal(isExternalAccount(user), true);
    assert.equal(isInternalAccount(user), false);
    assert.equal(isInternalManagementAccount(user), false);
  }
  assert.equal(isInternalAccount({ account_type: "INTERNAL", role: "staff" }), true);
  assert.equal(isInternalManagementAccount({ account_type: "INTERNAL", role: "admin" }), true);
});
