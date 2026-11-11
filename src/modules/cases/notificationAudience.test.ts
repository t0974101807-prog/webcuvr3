import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "notification-audience-test-"));
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ canViewNotification }, { default: db }] = await Promise.all([
  import("./notificationAudience"),
  import("../../db/database"),
]);
type AudienceUser = NonNullable<Parameters<typeof canViewNotification>[0]>;

const employee = { id: 12, username: "linh", name: "Nguyễn Linh", role: "lawyer", account_type: "INTERNAL" };

test("notification audience permits all internal staff and matching normalized roles", () => {
  assert.equal(canViewNotification(employee, { sendTo: "all" }), true);
  assert.equal(canViewNotification(employee, { sendTo: "Luật sư" }), true);
  assert.equal(canViewNotification(employee, { sendTo: "controller" }), false);
});

test("specific notifications are limited to the selected id or username", () => {
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["12"]' }), true);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["linh"]' }), true);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: '["admin"]' }), false);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: "[]" }), false);
});

test("case-scoped notifications require access to at least one selected case", () => {
  const access = (_user: AudienceUser, caseId: string) => caseId === "CASE-1";
  assert.equal(
    canViewNotification(employee, { sendTo: "all", selectedCases: '["CASE-1","CASE-2"]' }, access),
    true,
  );
  assert.equal(
    canViewNotification(employee, { sendTo: "all", selectedCases: '["CASE-2"]' }, access),
    false,
  );
});

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("external accounts and malformed recipient lists fail closed", () => {
  const externalAdmin = { id: 13, username: "portal-admin", role: "admin", account_type: "CUSTOMER" };
  assert.equal(canViewNotification(externalAdmin, { sendTo: "all" }), false);
  assert.equal(canViewNotification(null, { sendTo: "all" }), false);
  assert.equal(canViewNotification(employee, { sendTo: "specific", selectedUsers: "not-json" }), false);
  assert.equal(canViewNotification(employee, { sendTo: "all", selectedCases: "not-json" }), false);
});
