import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-auth-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SESSION_SECRET = randomBytes(32).toString("hex");

const [{ default: db }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./auth.service"),
]);
(db as any).isSyncingFromFirestore = true;

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("finds Admin username regardless of casing and surrounding whitespace", () => {
  const user = AuthService.findUserByUsernameOrPhone("  Admin  ");
  assert.equal(user?.username, "admin");
  assert.equal(user?.role, "admin");
});

test("uses the isolated temporary database for authentication tests", () => {
  assert.equal(db.name, process.env.SQLITE_DB_PATH);
});

test("returns no user for an empty login identifier", () => {
  assert.equal(AuthService.findUserByUsernameOrPhone("  "), null);
});

test("records failed logins from the latest database state instead of a stale user snapshot", () => {
  const username = `concurrent-login-failures-${testNow()}`;
  const userId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, login_failures)
    VALUES (?, ?, ?, ?, 0)
  `).run(username, "hashed-password", "Concurrent Login User", "staff").lastInsertRowid);
  const staleUser = AuthService.findUserByUsernameOrPhone(username);

  AuthService.recordFailedLogin(staleUser);
  AuthService.recordFailedLogin(staleUser);

  const state = db.prepare("SELECT login_failures, locked_until FROM users WHERE id = ?")
    .get(userId) as { login_failures: number; locked_until: string | null };
  assert.equal(state.login_failures, 2);
  assert.equal(state.locked_until, null);
});

test("finds a user by email as well as username and phone", () => {
  const username = `email-login-${testNow()}`;
  db.prepare(`INSERT INTO users (username, password, name, role, email, phone) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(username, "hashed-password", "Email Login User", "staff", "email-login@example.com", "+84123456789");

  const byEmail = AuthService.findUserByUsernameOrPhone("email-login@example.com");
  const byPhone = AuthService.findUserByUsernameOrPhone("+84123456789");

  assert.equal(byEmail?.email, "email-login@example.com");
  assert.equal(byPhone?.phone, "+84123456789");
});

test("keeps existing device registrations while adding a new device", () => {
  const username = `device-login-${testNow()}`;
  const row = db.prepare(`INSERT INTO users (username, password, name, role, known_devices) VALUES (?, ?, ?, ?, ?)`)
    .run(username, "hashed-password", "Device Login User", "staff", JSON.stringify(["device-a", "device-b"]));

  const result = AuthService.handleDeviceVerification(Number(row.lastInsertRowid), "device-c", JSON.stringify(["device-a", "device-b"]));

  assert.deepEqual(result.knownDevices, ["device-a", "device-b", "device-c"]);
  assert.equal(result.isNewDevice, true);
});

test("ignores blank device identifiers without rewriting known devices", () => {
  const username = `blank-device-login-${testNow()}`;
  const initialDevices = ["device-a", "device-b"];
  const userId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, known_devices)
    VALUES (?, ?, ?, ?, ?)
  `).run(username, "hashed-password", "Blank Device User", "staff", JSON.stringify(initialDevices)).lastInsertRowid);

  const result = AuthService.handleDeviceVerification(userId, "   ", JSON.stringify(initialDevices));
  const stored = db.prepare("SELECT known_devices FROM users WHERE id = ?").get(userId) as { known_devices: string };

  assert.equal(result.isNewDevice, false);
  assert.deepEqual(result.knownDevices, initialDevices);
  assert.equal(stored.known_devices, JSON.stringify(initialDevices));
});

test("migrates legacy plaintext passwords to bcrypt during login", () => {
  const username = `legacy-login-${testNow()}`;
  const row = db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(username, "Legacy@123", "Legacy Login User", "staff");

  const user = AuthService.findUserByUsernameOrPhone(username);
  assert.equal(AuthService.verifyAndMigratePassword("Legacy@123", user), true);

  const updated = db.prepare(`SELECT password, password_reset_required FROM users WHERE id = ?`).get(Number(row.lastInsertRowid)) as { password: string; password_reset_required: number };
  assert.match(updated.password, /^\$2[aby]\$/);
  assert.equal(updated.password_reset_required, 1);
});

test("allows only one active login session per account until that session is released", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`single-session-${testNow()}`, "hashed-password", "Single Session User", "staff").lastInsertRowid);
  const expiry = testNow() + 60_000;

  assert.equal(AuthService.claimLoginSession(userId, "session-device-a", expiry), true);
  assert.equal(AuthService.claimLoginSession(userId, "session-device-b", expiry), false);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-device-a"), true);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-device-b"), false);

  AuthService.releaseLoginSession(userId, "session-device-a");

  assert.equal(AuthService.claimLoginSession(userId, "session-device-b", expiry), true);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-device-a"), false);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-device-b"), true);
});

test("detects an active session on another browser but permits its owner and ignores expired sessions", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`active-session-check-${testNow()}`, "hashed-password", "Active Session User", "staff").lastInsertRowid);
  const activeExpiry = testNow() + 60_000;

  assert.equal(AuthService.claimLoginSession(userId, "session-browser-a", activeExpiry), true);
  assert.equal(AuthService.hasOtherActiveLoginSession(userId), true);
  assert.equal(AuthService.hasOtherActiveLoginSession(userId, "session-browser-b"), true);
  assert.equal(AuthService.hasOtherActiveLoginSession(userId, "session-browser-a"), false);

  AuthService.releaseLoginSession(userId, "session-browser-a");
  assert.equal(AuthService.claimLoginSession(userId, "session-expired", testNow() - 1), true);
  assert.equal(AuthService.hasOtherActiveLoginSession(userId), false);
});

test("does not replace another device's active session", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`local-session-replacement-${testNow()}`, "hashed-password", "Local Session User", "staff").lastInsertRowid);
  const expiry = testNow() + 60_000;

  assert.equal(AuthService.claimLoginSession(userId, "session-localhost", expiry), true);
  assert.equal(AuthService.claimLoginSession(userId, "session-loopback", expiry), false);
  assert.equal(AuthService.claimLoginSession(userId, "session-loopback", expiry), false);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-localhost"), true);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-loopback"), false);
});

test("rotates the active session only when the presented session owns it", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`rotate-session-${testNow()}`, "hashed-password", "Rotate Session User", "staff").lastInsertRowid);
  const expiry = testNow() + 60_000;

  assert.equal(AuthService.claimLoginSession(userId, "session-before-rotation", expiry), true);
  assert.equal(AuthService.claimLoginSession(userId, "session-attacker", expiry, "session-not-owner"), false);
  assert.equal(AuthService.claimLoginSession(userId, "session-after-rotation", expiry, "session-before-rotation"), true);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-before-rotation"), false);
  assert.equal(AuthService.isLoginSessionActive(userId, "session-after-rotation"), true);
});

test("replaces expired login sessions and supports IT revocation", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`expire-session-${testNow()}`, "hashed-password", "Expire Session User", "staff").lastInsertRowid);

  assert.equal(AuthService.claimLoginSession(userId, "expired-session", testNow() - 1), true);
  assert.equal(AuthService.claimLoginSession(userId, "replacement-session", testNow() + 60_000), true);
  assert.equal(AuthService.revokeLoginSession(userId), true);
  assert.equal(AuthService.isLoginSessionActive(userId, "replacement-session"), false);
});

test("invalidates the active login session after a password change", () => {
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`password-session-${testNow()}`, AuthService.hashPassword("Current@1234"), "Password Session User", "staff").lastInsertRowid);
  const sessionId = "password-change-session";
  assert.equal(AuthService.claimLoginSession(userId, sessionId, testNow() + 60_000), true);

  const result = AuthService.changePassword(userId, "Current@1234", "Updated@5678");

  assert.equal(result.success, true);
  assert.equal(AuthService.isLoginSessionActive(userId, sessionId), false);
});

test("clears the forced-reset flag and preserves the session completing the reset", () => {
  const userId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, password_reset_required)
    VALUES (?, ?, ?, ?, 1)
  `).run(`complete-password-reset-${testNow()}`, AuthService.hashPassword("Temporary@1234"), "Reset User", "staff").lastInsertRowid);
  const sessionId = "complete-password-reset-session";
  AuthService.claimLoginSession(userId, sessionId, testNow() + 60_000);

  const result = AuthService.changePassword(userId, "Temporary@1234", "Updated@5678", sessionId);
  const account = db.prepare("SELECT password_reset_required FROM users WHERE id = ?").get(userId) as { password_reset_required: number };

  assert.equal(result.success, true);
  assert.equal(account.password_reset_required, 0);
  assert.equal(AuthService.isLoginSessionActive(userId, sessionId), true);
});

test("requires password-reset accounts to change their password before protected requests", async () => {
  const { auth } = await import("../../middleware/auth");
  const userId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, password_reset_required)
    VALUES (?, ?, ?, ?, 1)
  `).run(`password-reset-${testNow()}`, AuthService.hashPassword("Temporary@1234"), "Reset User", "staff").lastInsertRowid);
  const sessionId = "password-reset-session";
  const user = { id: userId, username: "password-reset-user", role: "staff" };
  AuthService.claimLoginSession(userId, sessionId, testNow() + 60_000);

  const runAuth = (method: string, originalUrl: string) => {
    let statusCode = 200;
    let body: unknown;
    let cacheControl: string | undefined;
    let calledNext = false;
    const req = { headers: {}, method, originalUrl, path: new URL(originalUrl, "http://localhost").pathname, sessionID: sessionId, session: { user } };
    const res = {
      set(name: string, value: string) {
        if (name.toLowerCase() === "cache-control") cacheControl = value;
        return this;
      },
      status(code: number) { statusCode = code; return this; },
      json(value: unknown) { body = value; return this; },
    };
    auth(req, res, () => { calledNext = true; });
    return { statusCode, body, cacheControl, calledNext };
  };

  assert.equal(runAuth("GET", "/api/users").statusCode, 403);
  assert.deepEqual(runAuth("GET", "/api/users").body, {
    success: false,
    code: "PASSWORD_CHANGE_REQUIRED",
    error: "Đổi mật khẩu tạm thời trước khi tiếp tục.",
  });
  assert.equal(runAuth("GET", "/api/users").cacheControl, "no-store");
  assert.equal(runAuth("POST", "/api/users/change-password").statusCode, 403);
  assert.equal(runAuth("GET", "/api/users/me").statusCode, 403);
  assert.equal(runAuth("POST", "/api/auth/me").statusCode, 403);
  assert.equal(runAuth("POST", "/api/auth/change-password").calledNext, true);
  assert.equal(runAuth("POST", "/api/change-password").calledNext, true);
  assert.equal(runAuth("GET", "/api/auth/me").calledNext, true);
  assert.equal(runAuth("POST", "/api/auth/logout").calledNext, true);
});

test("rejects bearer tokens and session cookies after their account session is revoked", async () => {
  const { auth } = await import("../../middleware/auth");
  const userId = Number(db.prepare(`INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)`)
    .run(`revoked-token-${testNow()}`, "hashed-password", "Revoked Token User", "staff").lastInsertRowid);
  const sessionId = "revoked-auth-session";
  const user = { id: userId, username: "revoked-token-user", name: "Revoked Token User", role: "staff" };
  const token = AuthService.generateJwtToken(user, sessionId);
  assert.equal(AuthService.claimLoginSession(userId, sessionId, testNow() + 60_000), true);

  const runAuth = (req: Record<string, any>) => {
    let statusCode = 200;
    let body: unknown;
    let calledNext = false;
    const res = {
      status(code: number) { statusCode = code; return this; },
      json(value: unknown) { body = value; return this; },
    };
    auth(req, res, () => { calledNext = true; });
    return { statusCode, body, calledNext };
  };

  assert.equal(runAuth({ headers: { authorization: `Bearer ${token}` } }).calledNext, true);
  assert.equal(runAuth({ headers: {}, sessionID: sessionId, session: { user } }).calledNext, true);

  AuthService.revokeLoginSession(userId);

  assert.equal(runAuth({ headers: { authorization: `Bearer ${token}` } }).statusCode, 401);
  assert.equal(runAuth({ headers: {}, sessionID: sessionId, session: { user } }).statusCode, 401);
});
