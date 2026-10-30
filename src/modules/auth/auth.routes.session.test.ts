import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import express from "express";
import { test, after } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-auth-session-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: authRoutes }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./auth.routes"),
  import("./auth.service"),
]);

const sessions = new Map<string, { user?: Record<string, unknown> }>();
const app = express();
app.use(express.json());
app.use((req: any, _res, next) => {
  req.sessionID = req.header("x-test-session-id") || randomUUID();
  const createSession = (sessionId: string, data: { user?: Record<string, unknown> }) => ({
    ...data,
    regenerate(callback: (error?: Error | null) => void) {
      sessions.delete(req.sessionID);
      req.sessionID = randomUUID();
      req.session = createSession(req.sessionID, {});
      callback(null);
    },
    save(callback: (error?: Error | null) => void) {
      sessions.set(req.sessionID, { user: req.session.user });
      callback(null);
    },
    destroy(callback: (error?: Error | null) => void) {
      sessions.delete(req.sessionID);
      callback(null);
    },
  });
  req.session = createSession(req.sessionID, sessions.get(req.sessionID) || {});
  next();
});
app.use("/api", authRoutes);

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port.");
const baseUrl = `http://127.0.0.1:${address.port}`;

function createUser(username: string, role: string) {
  const password = "SecureTestPassword#42";
  const row = db.prepare(`
    INSERT INTO users (username, password, name, role, email, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(username, AuthService.hashPassword(password), username, role, `${username}@example.test`, `${Date.now()}`);
  return { id: Number(row.lastInsertRowid), username, password };
}

async function login(username: string, password: string, deviceId?: string) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, deviceId }),
  });
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("login is limited to one active device until logout or administrator revocation", async () => {
  const account = createUser(`session-user-${randomUUID()}`, "staff");
  const firstLogin = await login(account.username, account.password, "device-a");
  assert.equal(firstLogin.status, 200);
  const loginAuditEntry = db.prepare(`
    SELECT entityId, performedAt, result, details FROM audit_logs
    WHERE action = ? AND entityType = ? AND entityId = ?
    ORDER BY performedAt DESC LIMIT 1
  `).get("Đăng nhập thành công", "authentication", String(account.id)) as { entityId: string; performedAt: string; result: string; details: string } | undefined;
  assert.equal(loginAuditEntry?.entityId, String(account.id));
  assert.equal(Number.isNaN(Date.parse(loginAuditEntry?.performedAt || "")), false);
  assert.equal(loginAuditEntry?.result, "SUCCESS");
  assert.deepEqual(JSON.parse(loginAuditEntry?.details || "{}"), { isNewDevice: true });
  const firstResult = await firstLogin.json() as { token: string };
  const firstToken = JSON.parse(Buffer.from(firstResult.token.split(".")[1], "base64url").toString()) as { sid: string };

  const secondDeviceLogin = await login(account.username, account.password);
  assert.equal(secondDeviceLogin.status, 409);
  assert.equal((await secondDeviceLogin.json() as { code: string }).code, "ACCOUNT_SESSION_ACTIVE");

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${firstResult.token}` },
  });
  assert.equal(logout.status, 200);

  const replacementLogin = await login(account.username, account.password);
  assert.equal(replacementLogin.status, 200);
  const replacementResult = await replacementLogin.json() as { token: string };
  const replacementToken = JSON.parse(Buffer.from(replacementResult.token.split(".")[1], "base64url").toString()) as { sid: string };

  const administrator = createUser(`session-admin-${randomUUID()}`, "admin");
  const administratorLogin = await login(administrator.username, administrator.password);
  assert.equal(administratorLogin.status, 200);
  const administratorResult = await administratorLogin.json() as { token: string };
  const administratorToken = JSON.parse(Buffer.from(administratorResult.token.split(".")[1], "base64url").toString()) as { sid: string };

  const revoke = await fetch(`${baseUrl}/api/auth/sessions/${account.id}/revoke`, {
    method: "POST",
    headers: {
      "x-test-session-id": administratorToken.sid,
      Authorization: `Bearer ${administratorResult.token}`,
    },
  });
  assert.equal(revoke.status, 200);
  const auditEntry = db.prepare(`
    SELECT performedBy, result FROM audit_logs
    WHERE action = ? AND entityType = ? AND entityId = ?
    ORDER BY time DESC LIMIT 1
  `).get("REVOKE_LOGIN_SESSION", "account_login_sessions", String(account.id)) as { performedBy: string; result: string } | undefined;
  assert.equal(auditEntry?.performedBy, administrator.username);
  assert.equal(auditEntry?.result, "SUCCESS");

  const revokedSessionRequest = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { "x-test-session-id": replacementToken.sid },
  });
  assert.equal(revokedSessionRequest.status, 401);
});

test("failed login attempts are audited without storing the submitted username", async () => {
  const account = createUser(`failed-login-${randomUUID()}`, "staff");
  const response = await login(account.username, "incorrect-password");
  assert.equal(response.status, 401);

  const auditEntry = db.prepare(`
    SELECT user, entityId, result, details FROM audit_logs
    WHERE action = ? AND entityType = ?
    ORDER BY performedAt DESC LIMIT 1
  `).get("Đăng nhập thất bại", "authentication") as { user: string; entityId: string | null; result: string; details: string } | undefined;
  assert.equal(auditEntry?.user, "anonymous");
  assert.equal(auditEntry?.entityId, null);
  assert.equal(auditEntry?.result, "FAILURE");
  assert.deepEqual(JSON.parse(auditEntry?.details || "{}"), { reason: "invalid_credentials" });
  assert.equal(JSON.stringify(auditEntry).includes(account.username), false);
});

test("logout-all requires the account password, revokes every token, audits, and permits a new login", async () => {
  const account = createUser(`logout-all-user-${randomUUID()}`, "staff");
  const otherAccount = createUser(`logout-all-other-${randomUUID()}`, "staff");
  const firstLogin = await login(account.username, account.password);
  assert.equal(firstLogin.status, 200);
  const firstResult = await firstLogin.json() as { token: string };
  const firstToken = JSON.parse(Buffer.from(firstResult.token.split(".")[1], "base64url").toString()) as { sid: string };
  const otherSessionId = randomUUID();
  assert.equal(
    AuthService.claimLoginSession(otherAccount.id, otherSessionId, Date.now() + 60_000),
    true
  );

  const rejectedRevocation = await fetch(`${baseUrl}/api/auth/logout-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: account.username, password: "incorrect-password" }),
  });
  assert.equal(rejectedRevocation.status, 401);
  assert.equal(AuthService.isLoginSessionActive(account.id, firstToken.sid), true);

  const revoked = await fetch(`${baseUrl}/api/auth/logout-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: account.username, password: account.password, userId: otherAccount.id }),
  });
  assert.equal(revoked.status, 200);
  assert.equal(AuthService.isLoginSessionActive(account.id, firstToken.sid), false);
  assert.equal(AuthService.isLoginSessionActive(otherAccount.id, otherSessionId), true);

  const oldTokenRequest = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${firstResult.token}` },
  });
  assert.equal(oldTokenRequest.status, 401);

  const auditEntry = db.prepare(`
    SELECT performedBy, result FROM audit_logs
    WHERE action = ? AND entityType = ? AND entityId = ?
    ORDER BY time DESC LIMIT 1
  `).get("LOGOUT_ALL_LOGIN_SESSIONS", "account_login_sessions", String(account.id)) as {
    performedBy: string;
    result: string;
  } | undefined;
  assert.equal(auditEntry?.performedBy, account.username);
  assert.equal(auditEntry?.result, "SUCCESS");

  const nextLogin = await login(account.username, account.password);
  assert.equal(nextLogin.status, 200);
});
