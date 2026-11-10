import assert from "node:assert/strict";
import { test } from "node:test";
import { canCreateElevatedHrRole, canViewPayroll, isAllowedHrCreatedRole } from "./hrPermissions";

test("keeps salary access separate from HR profile-management access", () => {
  assert.equal(canViewPayroll("hr_admin", { manageHR: true, manageFinance: true }), false);
  assert.equal(canViewPayroll("manager", { manageFinance: false, manageUsers: false }), false);
  assert.equal(canViewPayroll("manager", { manageFinance: true }), true);
  assert.equal(canViewPayroll("director", { manageFinance: false, manageUsers: false }), false);
  assert.equal(canViewPayroll("director", { manageFinance: false, manageUsers: true }), true);
  assert.equal(canViewPayroll("accountant"), true);
});

test("restricts HR-only account creation to non-privileged staff roles", () => {
  assert.equal(canCreateElevatedHrRole("hr_admin", { manageHR: true }), false);
  assert.equal(isAllowedHrCreatedRole("lawyer"), true);
  assert.equal(isAllowedHrCreatedRole("admin"), false);
  assert.equal(isAllowedHrCreatedRole("director"), false);
  assert.equal(canCreateElevatedHrRole("hr_admin", { manageUsers: true }), true);
});
