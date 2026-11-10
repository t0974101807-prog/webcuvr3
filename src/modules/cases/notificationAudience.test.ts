import assert from "node:assert/strict";
import { test } from "node:test";
import { canViewNotification } from "./notificationAudience";

const employee = { id: 12, username: "linh", name: "Nguyễn Linh", role: "lawyer", case_id: "CASE-1" };

test("notification audience supports global, role, account, and case targeting", () => {
  assert.equal(canViewNotification(employee, { sendTo: "all", selectedUsers: "[]", selectedCases: "[]" }), true);
  assert.equal(canViewNotification(employee, { sendTo: "lawyer" }), true);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["12"]' }), true);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedCases: '["CASE-1"]' }), true);
});

test("authenticated users can view notices regardless of configured audience", () => {
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["admin"]' }), true);
  assert.equal(canViewNotification(employee, { sendTo: "controller", selectedUsers: "[]", selectedCases: "[]" }), true);
  assert.equal(canViewNotification(null, { sendTo: "all" }), false);
});

test("authenticated external accounts can view notices targeting internal roles", () => {
  const externalAdmin = { id: 13, username: "portal-admin", name: "Portal Admin", role: "admin", account_type: "CUSTOMER" };
  const adminNotice = { sendTo: "admin", selectedUsers: "[]", selectedCases: "[]" };

  assert.equal(canViewNotification(externalAdmin, adminNotice), true);
});