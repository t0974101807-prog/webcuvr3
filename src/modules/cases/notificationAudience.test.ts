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

test("notification audience does not expose targeted notices to unrelated users", () => {
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["admin"]' }), false);
  assert.equal(canViewNotification(employee, { sendTo: "controller", selectedUsers: "[]", selectedCases: "[]" }), false);
  assert.equal(canViewNotification(null, { sendTo: "all" }), false);
});