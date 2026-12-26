import assert from "node:assert/strict";
import { testNow } from "../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { after, test } from "node:test";
import os from "node:os";
import path from "node:path";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-user-auth-sync-test-"));
process.env.NODE_ENV = "test";
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { AuthService }, { revokeDeletedUserSessions, revokeUserSessionsIfAuthorizationChanges }] =
  await Promise.all([
    import("./database"),
    import("../modules/auth/auth.service"),
    import("./userAuthorizationSync"),
  ]);

function createUser(role = "admin", accountType = "INTERNAL") {
  const id = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, ?, ?, ?, ?)
  `).run(`auth-sync-${randomUUID()}`, "unused-test-hash", "Sync Test", role, accountType).lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  return { id, sessionId };
}

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("Firestore role changes revoke the affected user's active login session", () => {
  const user = createUser();

  assert.equal(revokeUserSessionsIfAuthorizationChanges(db, user.id, { role: "staff" }), true);
  assert.equal(AuthService.isLoginSessionActive(user.id, user.sessionId), false);
});

test("Firestore account-type changes revoke the affected user's active login session", () => {
  const user = createUser("admin", "INTERNAL");

  assert.equal(revokeUserSessionsIfAuthorizationChanges(db, user.id, { account_type: "CUSTOMER" }), true);
  assert.equal(AuthService.isLoginSessionActive(user.id, user.sessionId), false);
});

test("unchanged or unrelated Firestore user updates preserve the active login session", () => {
  const user = createUser();
  const unrelatedUpdate = { name: "Updated name" };

  assert.equal(revokeUserSessionsIfAuthorizationChanges(db, user.id, { role: "ADMIN" }), false);
  assert.equal(revokeUserSessionsIfAuthorizationChanges(db, user.id, unrelatedUpdate), false);
  assert.equal(AuthService.isLoginSessionActive(user.id, user.sessionId), true);
});

test("Firestore user removal revokes the user's active login session", () => {
  const user = createUser("staff");

  revokeDeletedUserSessions(db, String(user.id));
  assert.equal(AuthService.isLoginSessionActive(user.id, user.sessionId), false);
});
