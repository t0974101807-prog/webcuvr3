import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcrypt";
import express from "express";
import { test, after } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-auth-session-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");

const [{ default: db }, { default: authRoutes }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./auth.routes"),
  import("./auth.service"),
]);
const { config } = await import("../../config/env");
const { requirePermission, requireRoles } = await import("../../middleware/auth");
const {
  beginDeviceLoginVerification,
  resendDeviceLoginVerification,
  verifyDeviceLoginCode,
  DeviceLoginVerificationError,
} = await import("./deviceLoginVerification");

const sessions = new Map<string, { user?: Record<string, unknown> }>();
const testDeviceId = "auth-routes-test-device";
let testClientIpSequence = 0;
const app = express();
app.set("trust proxy", "loopback");
app.use(express.json());
app.use((req: any, _res, next) => {
  if (!req.header("x-forwarded-for")) {
    req.headers["x-forwarded-for"] = `198.18.${Math.floor(testClientIpSequence / 254)}.${(testClientIpSequence++ % 254) + 1}`;
  }
  req.sessionID = req.header("x-test-session-id") || randomUUID();
  const createSession = (sessionId: string, data: { user?: Record<string, unknown> }) => ({
    ...data,
    regenerate(callback: (error?: Error | null) => void) {
      if (req.header("x-test-fail-session-regenerate")) {
        callback(new Error("Injected session regeneration failure"));
        return;
      }
      sessions.delete(req.sessionID);
      req.sessionID = randomUUID();
      req.session = createSession(req.sessionID, {});
      callback(null);
    },
    save(callback: (error?: Error | null) => void) {
      if (req.header("x-test-fail-session-save")) {
        callback(new Error("Injected session persistence failure"));
        return;
      }
      sessions.set(req.sessionID, { user: req.session.user });
      callback(null);
    },
    destroy(callback: (error?: Error | null) => void) {
      if (req.header("x-test-fail-session-destroy")) {
        callback(new Error("Injected session destruction failure"));
        return;
      }
      sessions.delete(req.sessionID);
      callback(null);
    },
  });
  req.session = createSession(req.sessionID, sessions.get(req.sessionID) || {});
  next();
});
app.get("/test/authorization/admin", requireRoles("admin"), (_req, res) => res.json({ success: true }));
app.get("/test/authorization/manage-users", requirePermission("manageUsers"), (_req, res) => res.json({ success: true }));
app.use("/api", authRoutes);
app.use("/api/auth", authRoutes);

const server = app.listen(0, "127.0.0.1");
server.keepAliveTimeout = 60_000;
server.headersTimeout = 65_000;
await once(server, "listening");
const address = server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port.");
const baseUrl = `http://127.0.0.1:${address.port}`;
let sharedFixturePasswordHash: string | undefined;

function createUser(username: string, role: string, accountType = "INTERNAL") {
  const password = "SecureTestPassword#42";
  sharedFixturePasswordHash ??= bcrypt.hashSync(password, 4);
  const row = db.prepare(`
    INSERT INTO users (username, password, name, role, email, phone, account_type, known_devices)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    username,
    sharedFixturePasswordHash,
    username,
    role,
    `${username}@example.test`,
    `${testNow()}`,
    accountType,
    JSON.stringify([testDeviceId]),
  );
  return { id: Number(row.lastInsertRowid), username, password };
}

async function login(username: string, password: string, deviceId?: string) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, deviceId: deviceId ?? testDeviceId }),
  });
}

test("authorization uses the current database role and account type instead of stale token claims", async () => {
  const account = createUser(`stale-role-${randomUUID()}`, "admin");
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(account.id, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken({
    id: account.id,
    username: account.username,
    name: account.username,
    role: "admin",
    account_type: "INTERNAL",
  }, sessionId);
  sessions.set(sessionId, {
    user: {
      id: account.id,
      username: account.username,
      name: account.username,
      role: "admin",
      account_type: "INTERNAL",
    },
  });

  db.prepare("UPDATE users SET role = 'staff' WHERE id = ?").run(account.id);
  const staleAdminRole = await fetch(`${baseUrl}/test/authorization/admin`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(staleAdminRole.status, 403);
  const staleBrowserSessionRole = await fetch(`${baseUrl}/test/authorization/admin`, {
    headers: { "x-test-session-id": sessionId },
  });
  assert.equal(staleBrowserSessionRole.status, 403);

  db.prepare("UPDATE users SET role = 'admin', account_type = 'CUSTOMER' WHERE id = ?").run(account.id);
  const staleInternalAccountType = await fetch(`${baseUrl}/test/authorization/manage-users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(staleInternalAccountType.status, 403);
  AuthService.releaseLoginSession(account.id, sessionId);
  sessions.delete(sessionId);
});

test("new device logins require a one-time email code before a session is created", async () => {
  const account = createUser(`new-device-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET known_devices = '[]' WHERE id = ?").run(account.id);
  const deviceId = `new-device-${randomUUID()}`;
  let deliveredCode = "";
  const challenge = await beginDeviceLoginVerification(
    account.id,
    `${account.username}@example.test`,
    deviceId,
    async (_email, code) => { deliveredCode = code; },
  );
  assert.match(challenge.emailHint, /^n\*\*\*@example\.test$/);
  assert.match(deliveredCode, /^\d{6}$/);
  const storedChallenge = db.prepare("SELECT code_hash FROM device_login_challenges WHERE id = ?")
    .get(challenge.challengeId) as { code_hash: string };
  assert.notEqual(storedChallenge.code_hash, deliveredCode);
  assert.equal(AuthService.isLoginSessionActive(account.id, "unverified-session"), false);

  const response = await fetch(`${baseUrl}/api/auth/verify-device`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: challenge.challengeId, deviceId, code: deliveredCode }),
  });
  assert.equal(response.status, 200);
  const result = await response.json() as { token: string; isNewDevice: boolean };
  assert.equal(result.isNewDevice, true);
  const sessionId = JSON.parse(Buffer.from(result.token.split(".")[1], "base64url").toString()).sid as string;
  assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), true);
  assert.deepEqual(
    JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
    [deviceId],
  );

  const replay = await fetch(`${baseUrl}/api/auth/verify-device`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: challenge.challengeId, deviceId, code: deliveredCode }),
  });
  assert.equal(replay.status, 400);
  assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), true);
  AuthService.releaseLoginSession(account.id, sessionId);
});

test("device verification does not remember a device when explicitly disabled", async () => {
  const account = createUser(`temporary-device-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET known_devices = '[]' WHERE id = ?").run(account.id);
  const deviceId = `temporary-${randomUUID()}`;
  let deliveredCode = "";
  const challenge = await beginDeviceLoginVerification(
    account.id,
    `${account.username}@example.test`,
    deviceId,
    async (_email, code) => { deliveredCode = code; },
  );

  const response = await fetch(`${baseUrl}/api/auth/verify-device`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: challenge.challengeId,
      deviceId,
      code: deliveredCode,
      rememberDevice: false,
    }),
  });
  assert.equal(response.status, 200);
  const result = await response.json() as { token: string; isNewDevice: boolean };
  assert.equal(result.isNewDevice, false);
  assert.deepEqual(
    JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
    [],
  );

  const sessionId = JSON.parse(Buffer.from(result.token.split(".")[1], "base64url").toString()).sid as string;
  AuthService.releaseLoginSession(account.id, sessionId);
});

test("a new browser sees the active-session recovery path before receiving an unnecessary device code", async () => {
  const account = createUser(`active-browser-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET known_devices = '[]' WHERE id = ?").run(account.id);
  const activeSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(account.id, activeSessionId, testNow() + 60_000), true);

  const response = await login(account.username, account.password, `new-browser-${randomUUID()}`);
  assert.equal(response.status, 409);
  const payload = await response.json() as { code: string; message: string };
  assert.equal(payload.code, "ACCOUNT_SESSION_ACTIVE");
  assert.match(payload.message, /24 giờ/);
  assert.match(payload.message, /đóng trình duyệt/);
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM device_login_challenges WHERE user_id = ?")
      .get(account.id) as { count: number }).count,
    0,
  );

  AuthService.releaseLoginSession(account.id, activeSessionId);
});

test("resending consumes the previous code and failed attempts remain counted", async () => {
  const account = createUser(`otp-limits-${randomUUID()}`, "staff");
  const deviceId = `otp-device-${randomUUID()}`;
  let oldCode = "";
  const initial = await beginDeviceLoginVerification(
    account.id,
    `${account.username}@example.test`,
    deviceId,
    async (_email, code) => { oldCode = code; },
  );
  assert.match(oldCode, /^\d{6}$/);

  let newCode = "";
  const resent = await resendDeviceLoginVerification(
    initial.challengeId,
    deviceId,
    async (_email, code) => { newCode = code; },
  );
  assert.notEqual(resent.challengeId, initial.challengeId);
  assert.throws(
    () => verifyDeviceLoginCode(initial.challengeId, deviceId, oldCode),
    (error: unknown) => error instanceof DeviceLoginVerificationError && error.code === "INVALID_CHALLENGE",
  );
  const wrongCode = newCode === "000000" ? "000001" : "000000";
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.throws(
      () => verifyDeviceLoginCode(resent.challengeId, deviceId, wrongCode),
      (error: unknown) => error instanceof DeviceLoginVerificationError && error.code === "INVALID_CODE",
    );
  }
  assert.throws(
    () => verifyDeviceLoginCode(resent.challengeId, deviceId, newCode),
    (error: unknown) => error instanceof DeviceLoginVerificationError && error.code === "INVALID_CHALLENGE",
  );

  const retained = db.prepare(`
    SELECT COUNT(*) AS count
    FROM device_login_challenges
    WHERE user_id = ? AND created_at > ?
  `).get(account.id, testNow() - 60 * 60 * 1000) as { count: number };
  assert.equal(retained.count, 2);

  for (let request = 0; request < 3; request++) {
    await beginDeviceLoginVerification(
      account.id,
      `${account.username}@example.test`,
      `rate-limit-device-${request}-${randomUUID()}`,
      async () => {},
    );
  }
  await assert.rejects(
    beginDeviceLoginVerification(
      account.id,
      `${account.username}@example.test`,
      `rate-limit-device-${randomUUID()}`,
      async () => {},
    ),
    (error: unknown) => error instanceof DeviceLoginVerificationError && error.code === "RATE_LIMITED",
  );
});

test("unknown devices fail closed when email verification is not configured", async () => {
  const account = createUser(`otp-unconfigured-${randomUUID()}`, "staff");
  const deviceId = `unconfigured-device-${randomUUID()}`;
  const smtpConfig = {
    host: config.SMTP_HOST,
    user: config.SMTP_USER,
    password: config.SMTP_PASSWORD,
    from: config.SMTP_FROM,
  };
  config.SMTP_HOST = "";
  config.SMTP_USER = "";
  config.SMTP_PASSWORD = "";
  config.SMTP_FROM = "";

  try {
    const response = await login(account.username, account.password, deviceId);
    assert.equal(response.status, 503);
    assert.equal((await response.json() as { code: string }).code, "EMAIL_NOT_CONFIGURED");
    assert.equal(AuthService.isLoginSessionActive(account.id, "unverified-session"), false);
    assert.deepEqual(
      JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
      [testDeviceId],
    );
  } finally {
    config.SMTP_HOST = smtpConfig.host;
    config.SMTP_USER = smtpConfig.user;
    config.SMTP_PASSWORD = smtpConfig.password;
    config.SMTP_FROM = smtpConfig.from;
  }
});

test("local development can verify a new admin device from the server terminal without SMTP or email", async () => {
  const account = createUser(`admin-local-${randomUUID()}`, "admin");
  db.prepare("UPDATE users SET email = '', known_devices = '[]' WHERE id = ?").run(account.id);
  const deviceId = `local-admin-device-${randomUUID()}`;
  const previousEnvironment = process.env.NODE_ENV;
  const smtpConfig = {
    host: config.SMTP_HOST,
    user: config.SMTP_USER,
    password: config.SMTP_PASSWORD,
    from: config.SMTP_FROM,
  };
  const originalInfo = console.info;
  const logs: string[] = [];
  process.env.NODE_ENV = "development";
  config.SMTP_HOST = "";
  config.SMTP_USER = "";
  config.SMTP_PASSWORD = "";
  config.SMTP_FROM = "";
  console.info = (...values: unknown[]) => { logs.push(values.join(" ")); };

  try {
    const loginResponse = await login(account.username, account.password, deviceId);
    assert.equal(loginResponse.status, 202);
    const challenge = await loginResponse.json() as { challengeId: string; emailHint: string };
    assert.equal(challenge.emailHint, "terminal chạy ứng dụng local");
    const code = logs.join("\n").match(/Local development device verification code: (\d{6})/)?.[1];
    assert.ok(code, "the local-only code should be available in the server terminal");

    const verifyResponse = await fetch(`${baseUrl}/api/auth/verify-device`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: challenge.challengeId, deviceId, code }),
    });
    assert.equal(verifyResponse.status, 200);
    const result = await verifyResponse.json() as { token: string };
    const sessionId = JSON.parse(Buffer.from(result.token.split(".")[1], "base64url").toString()).sid as string;
    AuthService.releaseLoginSession(account.id, sessionId);
  } finally {
    console.info = originalInfo;
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    config.SMTP_HOST = smtpConfig.host;
    config.SMTP_USER = smtpConfig.user;
    config.SMTP_PASSWORD = smtpConfig.password;
    config.SMTP_FROM = smtpConfig.from;
  }
});

test("authentication route aliases share the same login, identity, logout, and logout-all behavior", async () => {
  const loginPaths = ["/api/login", "/api/auth/login", "/api/auth/auth/login"];
  for (const [index, endpoint] of loginPaths.entries()) {
    const account = createUser(`login-alias-${index}-${randomUUID()}`, "staff");
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: account.username, password: account.password, deviceId: testDeviceId }),
    });
    assert.equal(response.status, 200, `${endpoint} should accept valid credentials`);
  }

  for (const endpoint of loginPaths) {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: { invalid: true }, password: [] }),
    });
    assert.equal(response.status, 401, `${endpoint} should reject malformed credentials`);
    assert.equal((await response.json() as { message: string }).message, "Tên đăng nhập hoặc mật khẩu không đúng");
  }

  const identityPaths = ["/api/me", "/api/auth/me", "/api/auth/auth/me"];
  for (const [index, endpoint] of identityPaths.entries()) {
    const account = createUser(`identity-alias-${index}-${randomUUID()}`, "staff");
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as { token: string };
    const response = await fetch(`${baseUrl}${endpoint}`, {
      headers: { Authorization: `Bearer ${loginResult.token}` },
    });
    assert.equal(response.status, 200, `${endpoint} should return the authenticated user`);
    assert.equal((await response.json() as { user: { id: number } }).user.id, account.id);
  }

  const logoutPaths = ["/api/logout", "/api/auth/logout", "/api/auth/auth/logout"];
  const passwordChangePaths = [
    "/api/change-password",
    "/api/auth/change-password",
    "/api/auth/auth/change-password",
  ];
  for (const endpoint of [...identityPaths.map(path => ["GET", path] as const),
    ...logoutPaths.map(path => ["POST", path] as const),
    ...passwordChangePaths.map(path => ["POST", path] as const)]) {
    const [method, routePath] = endpoint;
    const response = await fetch(`${baseUrl}${routePath}`, { method });
    assert.equal(response.status, 401, `${method} ${routePath} should require authentication`);
  }
  for (const endpoint of [
    "/api/auth/sessions/1/revoke",
    "/api/auth/auth/sessions/1/revoke",
  ]) {
    const response = await fetch(`${baseUrl}${endpoint}`, { method: "POST" });
    assert.equal(response.status, 401, `POST ${endpoint} should require administrator authentication`);
  }

  for (const [index, endpoint] of logoutPaths.entries()) {
    const account = createUser(`logout-alias-${index}-${randomUUID()}`, "staff");
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as { token: string };
    const sessionId = JSON.parse(Buffer.from(loginResult.token.split(".")[1], "base64url").toString()).sid as string;
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginResult.token}` },
    });
    assert.equal(response.status, 200, `${endpoint} should revoke the current session`);
    assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), false);
  }

  const destroyFailureAccount = createUser(`logout-destroy-failure-${randomUUID()}`, "staff");
  const destroyFailureLogin = await login(destroyFailureAccount.username, destroyFailureAccount.password);
  assert.equal(destroyFailureLogin.status, 200);
  const destroyFailureResult = await destroyFailureLogin.json() as { token: string };
  const destroyFailureSessionId = JSON.parse(
    Buffer.from(destroyFailureResult.token.split(".")[1], "base64url").toString()
  ).sid as string;
  const destroyFailureResponse = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${destroyFailureResult.token}`,
      "x-test-session-id": destroyFailureSessionId,
      "x-test-fail-session-destroy": "true",
    },
  });
  assert.equal(destroyFailureResponse.status, 500);
  assert.equal(AuthService.isLoginSessionActive(destroyFailureAccount.id, destroyFailureSessionId), false);

  const logoutAllPaths = ["/api/logout-all", "/api/auth/logout-all", "/api/auth/auth/logout-all"];
  for (const [index, endpoint] of logoutAllPaths.entries()) {
    const account = createUser(`logout-all-alias-${index}-${randomUUID()}`, "staff");
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as { token: string };
    const sessionId = JSON.parse(Buffer.from(loginResult.token.split(".")[1], "base64url").toString()).sid as string;
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: account.username, password: account.password, deviceId: testDeviceId }),
    });
    assert.equal(response.status, 200, `${endpoint} should revoke sessions after password confirmation`);
    assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), false);
  }

  for (const [index, endpoint] of logoutAllPaths.entries()) {
    const account = createUser(`logout-all-denied-${index}-${randomUUID()}`, "staff");
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as { token: string };
    const sessionId = JSON.parse(Buffer.from(loginResult.token.split(".")[1], "base64url").toString()).sid as string;
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: account.username, password: "incorrect-password" }),
    });
    assert.equal(response.status, 401, `${endpoint} should require the correct account password`);
    assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), true);
  }
});

test("login accepts only string device identifiers and preserves known-device registrations", async () => {
  const account = createUser(`device-verification-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET known_devices = ? WHERE id = ?")
    .run(JSON.stringify([" trusted-device ", "trusted-device"]), account.id);

  const loginWithMalformedDevice = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: account.username, password: account.password, deviceId: { id: "injected" } }),
  });
  assert.equal(loginWithMalformedDevice.status, 400);
  assert.deepEqual(
    JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
    [" trusted-device ", "trusted-device"],
  );

  const blankDeviceLogin = await login(account.username, account.password, "   ");
  assert.equal(blankDeviceLogin.status, 400);
  assert.deepEqual(
    JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
    [" trusted-device ", "trusted-device"],
  );
  const knownDeviceLogin = await login(account.username, account.password, "trusted-device");
  assert.equal(knownDeviceLogin.status, 200);
  const knownDeviceResult = await knownDeviceLogin.json() as { token: string; isNewDevice: boolean };
  assert.equal(knownDeviceResult.isNewDevice, false);
  const knownDeviceSessionId = JSON.parse(
    Buffer.from(knownDeviceResult.token.split(".")[1], "base64url").toString()
  ).sid as string;
  assert.equal(AuthService.releaseLoginSession(account.id, knownDeviceSessionId), true);

  const newDeviceLogin = await login(account.username, account.password, "new-device");
  assert.equal(newDeviceLogin.status, 503);
  assert.equal((await newDeviceLogin.json() as { code: string }).code, "EMAIL_NOT_CONFIGURED");
  assert.deepEqual(
    JSON.parse((db.prepare("SELECT known_devices FROM users WHERE id = ?").get(account.id) as { known_devices: string }).known_devices),
    ["trusted-device"],
  );
});

test("login accepts a user's phone and email identifiers without widening account scope", async () => {
  const account = createUser(`alternate-login-${randomUUID()}`, "staff");
  const identifiers = db.prepare("SELECT phone, email FROM users WHERE id = ?")
    .get(account.id) as { phone: string; email: string };

  for (const identifier of [identifiers.phone, identifiers.email]) {
    const response = await login(identifier, account.password);
    assert.equal(response.status, 200);
    const result = await response.json() as { user: { id: number }; token: string };
    assert.equal(result.user.id, account.id);
    const sessionId = JSON.parse(Buffer.from(result.token.split(".")[1], "base64url").toString()).sid as string;
    assert.equal(AuthService.releaseLoginSession(account.id, sessionId), true);
  }
});

test("browser sessions are authorized only while active and logout destroys the browser session", async () => {
  const account = createUser(`browser-session-${randomUUID()}`, "staff");
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(account.id, sessionId, testNow() + 60_000), true);
  sessions.set(sessionId, {
    user: {
      id: account.id,
      username: account.username,
      name: account.username,
      role: "staff",
      account_type: "INTERNAL",
    },
  });

  const identity = await fetch(`${baseUrl}/api/me`, {
    headers: { "x-test-session-id": sessionId },
  });
  assert.equal(identity.status, 200);
  assert.equal((await identity.json() as { user: { id: number } }).user.id, account.id);

  const logout = await fetch(`${baseUrl}/api/logout`, {
    method: "POST",
    headers: { "x-test-session-id": sessionId },
  });
  assert.equal(logout.status, 200);
  assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), false);
  assert.equal(sessions.has(sessionId), false);

  const expiredBrowserSession = await fetch(`${baseUrl}/api/me`, {
    headers: { "x-test-session-id": sessionId },
  });
  assert.equal(expiredBrowserSession.status, 401);
});

test("a validly signed token without an active server session cannot access protected auth routes", async () => {
  const account = createUser(`unclaimed-session-${randomUUID()}`, "admin");
  const token = AuthService.generateJwtToken({
    id: account.id,
    username: account.username,
    name: account.username,
    role: "admin",
    account_type: "INTERNAL",
  }, randomUUID());
  const protectedRequests: Array<{ method: string; path: string; body?: object }> = [
    { method: "GET", path: "/api/me" },
    { method: "GET", path: "/api/auth/me" },
    { method: "GET", path: "/api/auth/auth/me" },
    { method: "POST", path: "/api/logout" },
    { method: "POST", path: "/api/auth/logout" },
    { method: "POST", path: "/api/auth/auth/logout" },
    { method: "POST", path: "/api/change-password", body: { currentPassword: "x", newPassword: "y" } },
    { method: "POST", path: "/api/auth/change-password", body: { currentPassword: "x", newPassword: "y" } },
    { method: "POST", path: "/api/auth/auth/change-password", body: { currentPassword: "x", newPassword: "y" } },
    { method: "POST", path: "/api/auth/sessions/1/revoke" },
    { method: "POST", path: "/api/auth/auth/sessions/1/revoke" },
  ];

  for (const request of protectedRequests) {
    const response = await fetch(`${baseUrl}${request.path}`, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(request.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(request.body ? { body: JSON.stringify(request.body) } : {}),
    });
    assert.equal(response.status, 401, `${request.method} ${request.path} must reject an unclaimed session`);
  }
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("login is limited to one active device until logout or administrator revocation", async () => {
  const account = createUser(`session-user-${randomUUID()}`, "staff");
  const firstLogin = await login(account.username, account.password, testDeviceId);
  assert.equal(firstLogin.status, 200);
  const loginAuditEntry = db.prepare(`
    SELECT entityId, performedAt, result, details FROM audit_logs
    WHERE action = ? AND entityType = ? AND entityId = ?
    ORDER BY performedAt DESC LIMIT 1
  `).get("Đăng nhập thành công", "authentication", String(account.id)) as { entityId: string; performedAt: string; result: string; details: string } | undefined;
  assert.equal(loginAuditEntry?.entityId, String(account.id));
  assert.equal(Number.isNaN(Date.parse(loginAuditEntry?.performedAt || "")), false);
  assert.equal(loginAuditEntry?.result, "SUCCESS");
  assert.deepEqual(JSON.parse(loginAuditEntry?.details || "{}"), { isNewDevice: false });
  const firstResult = await firstLogin.json() as { token: string };
  const firstToken = JSON.parse(Buffer.from(firstResult.token.split(".")[1], "base64url").toString()) as { sid: string };

  const secondDeviceLogin = await login(account.username, account.password, testDeviceId);
  assert.equal(secondDeviceLogin.status, 409);
  assert.equal((await secondDeviceLogin.json() as { code: string }).code, "ACCOUNT_SESSION_ACTIVE");

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${firstResult.token}` },
  });
  assert.equal(logout.status, 200);

  const replacementLogin = await login(account.username, account.password, testDeviceId);
  assert.equal(replacementLogin.status, 200);
  const replacementResult = await replacementLogin.json() as { token: string };
  const replacementToken = JSON.parse(Buffer.from(replacementResult.token.split(".")[1], "base64url").toString()) as { sid: string };

  const administrator = createUser(`session-admin-${randomUUID()}`, "admin");
  const administratorLogin = await login(administrator.username, administrator.password, testDeviceId);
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

test("unknown accounts and invalid passwords use the same public login response", async () => {
  const knownAccount = createUser(`login-enumeration-${randomUUID()}`, "staff");
  const responses = await Promise.all([
    login(`missing-${randomUUID()}`, "SecureTestPassword#42"),
    login(knownAccount.username, "IncorrectPassword#42"),
  ]);
  const responseBodies = await Promise.all(responses.map(async response => ({
    status: response.status,
    body: await response.json() as { success: boolean; message: string },
  })));

  assert.equal(responseBodies[0].status, 401);
  assert.deepEqual(responseBodies[0].body, responseBodies[1].body);
  assert.deepEqual(responseBodies[0].body, {
    success: false,
    message: "Tên đăng nhập hoặc mật khẩu không đúng",
  });
  assert.equal(AuthService.isLoginSessionActive(knownAccount.id, "unclaimed"), false);
});

test("login lockout applies stricter thresholds to administrator accounts and blocks logout-all", async () => {
  const staff = createUser(`lockout-staff-${randomUUID()}`, "staff");
  const staffSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(staff.id, staffSessionId, testNow() + 60_000), true);
  db.prepare("UPDATE users SET login_failures = 9 WHERE id = ?").run(staff.id);

  const staffFailure = await login(staff.username, "IncorrectPassword#42");
  assert.equal(staffFailure.status, 401);
  const staffLock = db.prepare("SELECT login_failures, locked_until FROM users WHERE id = ?")
    .get(staff.id) as { login_failures: number; locked_until: string };
  assert.equal(staffLock.login_failures, 0);
  assert.ok(Date.parse(staffLock.locked_until) > testNow());
  const staffLockedLogin = await login(staff.username, staff.password);
  assert.equal(staffLockedLogin.status, 423);
  const lockedLogoutAll = await fetch(`${baseUrl}/api/auth/logout-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: staff.username, password: staff.password }),
  });
  assert.equal(lockedLogoutAll.status, 423);
  assert.equal(AuthService.isLoginSessionActive(staff.id, staffSessionId), true);

  const administrator = createUser(`lockout-admin-${randomUUID()}`, "admin");
  db.prepare("UPDATE users SET login_failures = 4 WHERE id = ?").run(administrator.id);
  const administratorFailure = await login(administrator.username, "IncorrectPassword#42");
  assert.equal(administratorFailure.status, 401);
  const administratorLock = db.prepare("SELECT login_failures, locked_until FROM users WHERE id = ?")
    .get(administrator.id) as { login_failures: number; locked_until: string };
  assert.equal(administratorLock.login_failures, 0);
  assert.ok(Date.parse(administratorLock.locked_until) - testNow() > 29 * 60 * 1000);
});

test("login releases a claimed session when persistence fails and does not claim one when rotation fails", async () => {
  const saveFailureAccount = createUser(`session-save-failure-${randomUUID()}`, "staff");
  const saveFailure = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-fail-session-save": "true",
    },
    body: JSON.stringify({ username: saveFailureAccount.username, password: saveFailureAccount.password, deviceId: testDeviceId }),
  });
  assert.equal(saveFailure.status, 500);
  const claimedButUnpersisted = db.prepare("SELECT session_id FROM account_login_sessions WHERE user_id = ?")
    .get(saveFailureAccount.id);
  assert.equal(claimedButUnpersisted, undefined);

  const regenerateFailureAccount = createUser(`session-rotation-failure-${randomUUID()}`, "staff");
  const regenerateFailure = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-fail-session-regenerate": "true",
    },
    body: JSON.stringify({ username: regenerateFailureAccount.username, password: regenerateFailureAccount.password, deviceId: testDeviceId }),
  });
  assert.equal(regenerateFailure.status, 500);
  assert.equal(
    db.prepare("SELECT session_id FROM account_login_sessions WHERE user_id = ?").get(regenerateFailureAccount.id),
    undefined
  );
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
    AuthService.claimLoginSession(otherAccount.id, otherSessionId, testNow() + 60_000),
    true
  );

  const rejectedRevocation = await fetch(`${baseUrl}/api/auth/logout-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: account.username, password: "incorrect-password" }),
  });
  assert.equal(rejectedRevocation.status, 401);
  assert.equal(AuthService.isLoginSessionActive(account.id, firstToken.sid), true);
  const failedAttempt = db.prepare("SELECT login_failures, locked_until FROM users WHERE id = ?")
    .get(account.id) as { login_failures: number; locked_until: string | null };
  assert.equal(failedAttempt.login_failures, 1);
  assert.equal(failedAttempt.locked_until, null);

  const revoked = await fetch(`${baseUrl}/api/auth/logout-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: account.username, password: account.password, userId: otherAccount.id }),
  });
  assert.equal(revoked.status, 200);
  assert.equal(AuthService.isLoginSessionActive(account.id, firstToken.sid), false);
  assert.equal(AuthService.isLoginSessionActive(otherAccount.id, otherSessionId), true);
  const clearedFailures = db.prepare("SELECT login_failures, locked_until FROM users WHERE id = ?")
    .get(account.id) as { login_failures: number; locked_until: string | null };
  assert.equal(clearedFailures.login_failures, 0);
  assert.equal(clearedFailures.locked_until, null);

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

test("logout-all rejects incomplete credentials and unknown accounts through every mount alias", async () => {
  const endpoints = ["/api/logout-all", "/api/auth/logout-all", "/api/auth/auth/logout-all"];
  for (const endpoint of endpoints) {
    for (const body of [undefined, {}, [], { username: "known-user" }, { username: " ", password: "password" }]) {
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
        ...(body === undefined ? {} : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      assert.equal(response.status, 401, `${endpoint} should reject missing credentials`);
    }

    const response = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: `unknown-${randomUUID()}`, password: "any-password" }),
    });
    assert.equal(response.status, 401, `${endpoint} should reject unknown accounts`);
    assert.equal(
      (await response.json() as { message: string }).message,
      "Tên đăng nhập hoặc mật khẩu không đúng",
    );
  }
});

test("login rejects malformed credentials and all password-change aliases update only the authenticated account", async () => {
  const malformedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: {}, password: [] }),
  });
  assert.equal(malformedLogin.status, 401);

  const passwordChangePaths = [
    "/api/change-password",
    "/api/auth/change-password",
    "/api/auth/auth/change-password",
  ];
  for (const [index, endpoint] of passwordChangePaths.entries()) {
    const account = createUser(`password-change-${index}-${randomUUID()}`, "staff");
    const otherAccount = createUser(`password-change-other-${index}-${randomUUID()}`, "staff");
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 200);
    const loginResult = await loginResponse.json() as { token: string };
    const tokenPayload = JSON.parse(Buffer.from(loginResult.token.split(".")[1], "base64url").toString()) as { sid: string };
    const headers = {
      Authorization: `Bearer ${loginResult.token}`,
      "Content-Type": "application/json",
    };

    const malformedChange = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currentPassword: {}, newPassword: "ReplacementPassword#43" }),
    });
    assert.equal(malformedChange.status, 400);

    const incorrectCurrentPassword = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currentPassword: "IncorrectPassword#42", newPassword: "ReplacementPassword#43" }),
    });
    assert.equal(incorrectCurrentPassword.status, 400);

    const invalidNewPassword = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ currentPassword: account.password, newPassword: "short" }),
    });
    assert.equal(invalidNewPassword.status, 400);

    const unchangedAfterRejectedChanges = db.prepare("SELECT password FROM users WHERE id = ?")
      .get(account.id) as { password: string };
    assert.equal(AuthService.verifyPassword(account.password, unchangedAfterRejectedChanges.password), true);
    assert.equal(AuthService.isLoginSessionActive(account.id, tokenPayload.sid), true);

    const newPassword = "ReplacementPassword#43";
    const changeResponse = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        currentPassword: account.password,
        newPassword,
        userId: otherAccount.id,
      }),
    });
    assert.equal(changeResponse.status, 200);
    assert.equal(AuthService.isLoginSessionActive(account.id, tokenPayload.sid), true);

    const updatedUser = db.prepare("SELECT password, password_reset_required FROM users WHERE id = ?")
      .get(account.id) as { password: string; password_reset_required: number };
    assert.equal(AuthService.verifyPassword(newPassword, updatedUser.password), true);
    assert.equal(updatedUser.password_reset_required, 0);
    const unchangedOtherPassword = db.prepare("SELECT password FROM users WHERE id = ?")
      .get(otherAccount.id) as { password: string };
    assert.equal(AuthService.verifyPassword(otherAccount.password, unchangedOtherPassword.password), true);
  }
});

test("the nested auth mount permits required-password-reset accounts to reach self-service recovery routes", async () => {
  const account = createUser(`nested-reset-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET password_reset_required = 1 WHERE id = ?").run(account.id);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(account.id, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken({
    id: account.id,
    username: account.username,
    name: account.username,
    role: "staff",
    account_type: "INTERNAL",
  }, sessionId);
  const headers = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  };

  const meResponse = await fetch(`${baseUrl}/api/auth/auth/me`, { headers });
  assert.equal(meResponse.status, 200);

  const changeResponse = await fetch(`${baseUrl}/api/auth/auth/change-password`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      currentPassword: account.password,
      newPassword: "NestedAliasReplacement#44",
    }),
  });
  assert.equal(changeResponse.status, 200);

  const updatedUser = db.prepare("SELECT password, password_reset_required FROM users WHERE id = ?")
    .get(account.id) as { password: string; password_reset_required: number };
  assert.equal(updatedUser.password_reset_required, 0);
  assert.equal(AuthService.verifyPassword("NestedAliasReplacement#44", updatedUser.password), true);
  assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), true);

  const logoutAccount = createUser(`nested-reset-logout-${randomUUID()}`, "staff");
  db.prepare("UPDATE users SET password_reset_required = 1 WHERE id = ?").run(logoutAccount.id);
  const logoutSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(logoutAccount.id, logoutSessionId, testNow() + 60_000), true);
  const logoutToken = AuthService.generateJwtToken({
    id: logoutAccount.id,
    username: logoutAccount.username,
    name: logoutAccount.username,
    role: "staff",
    account_type: "INTERNAL",
  }, logoutSessionId);
  const logoutResponse = await fetch(`${baseUrl}/api/auth/auth/logout`, {
    method: "POST",
    headers: { Authorization: "Bearer " + logoutToken },
  });
  assert.equal(logoutResponse.status, 200);
  assert.equal(AuthService.isLoginSessionActive(logoutAccount.id, logoutSessionId), false);
});

test("administrator session revocation aliases enforce the same internal-role policy", async () => {
  const endpoints = [
    (userId: string | number) => `/api/auth/sessions/${userId}/revoke`,
    (userId: string | number) => `/api/auth/auth/sessions/${userId}/revoke`,
  ];

  for (const [index, role] of ["admin", "director", "deputyDirector"].entries()) {
    const operator = createUser(`revoke-operator-${index}-${randomUUID()}`, role);
    const operatorSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(operator.id, operatorSessionId, testNow() + 60_000), true);
    const operatorToken = AuthService.generateJwtToken({
      id: operator.id,
      username: operator.username,
      name: operator.username,
      role,
      account_type: "INTERNAL",
    }, operatorSessionId);

    for (const endpoint of endpoints) {
      const target = createUser(`revoke-target-${randomUUID()}`, "staff");
      const targetSessionId = randomUUID();
      assert.equal(AuthService.claimLoginSession(target.id, targetSessionId, testNow() + 60_000), true);
      const response = await fetch(`${baseUrl}${endpoint(target.id)}`, {
        method: "POST",
        headers: { Authorization: "Bearer " + operatorToken },
      });
      assert.equal(response.status, 200, `${role} should be able to revoke via ${endpoint(target.id)}`);
      assert.equal(AuthService.isLoginSessionActive(target.id, targetSessionId), false);
    }
  }

  for (const [index, actor] of [
    createUser(`revoke-denied-staff-${randomUUID()}`, "staff"),
    createUser(`revoke-denied-external-admin-${randomUUID()}`, "admin", "CUSTOMER"),
  ].entries()) {
    const actorSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(actor.id, actorSessionId, testNow() + 60_000), true);
    const actorToken = AuthService.generateJwtToken({
      id: actor.id,
      username: actor.username,
      name: actor.username,
      role: index === 0 ? "staff" : "admin",
      account_type: index === 0 ? "INTERNAL" : "CUSTOMER",
    }, actorSessionId);

    for (const endpoint of endpoints) {
      const target = createUser(`revoke-protected-${randomUUID()}`, "staff");
      const targetSessionId = randomUUID();
      assert.equal(AuthService.claimLoginSession(target.id, targetSessionId, testNow() + 60_000), true);
      const response = await fetch(`${baseUrl}${endpoint(target.id)}`, {
        method: "POST",
        headers: { Authorization: "Bearer " + actorToken },
      });
      assert.equal(response.status, 403, `unauthorized actor should be denied via ${endpoint(target.id)}`);
      assert.equal(AuthService.isLoginSessionActive(target.id, targetSessionId), true);
    }
  }

  for (const [index, updatedAccount] of [
    { role: "staff", accountType: "INTERNAL" },
    { role: "admin", accountType: "CUSTOMER" },
  ].entries()) {
    const actor = createUser(`revoke-stale-admin-${index}-${randomUUID()}`, "admin");
    const actorSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(actor.id, actorSessionId, testNow() + 60_000), true);
    const staleAdminToken = AuthService.generateJwtToken({
      id: actor.id,
      username: actor.username,
      name: actor.username,
      role: "admin",
      account_type: "INTERNAL",
    }, actorSessionId);
    const target = createUser(`revoke-stale-admin-target-${randomUUID()}`, "staff");
    const targetSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(target.id, targetSessionId, testNow() + 60_000), true);
    db.prepare("UPDATE users SET role = ?, account_type = ? WHERE id = ?")
      .run(updatedAccount.role, updatedAccount.accountType, actor.id);

    for (const endpoint of endpoints) {
      const response = await fetch(`${baseUrl}${endpoint(target.id)}`, {
        method: "POST",
        headers: { Authorization: "Bearer " + staleAdminToken },
      });
      assert.equal(response.status, 403, "revocation must use the current database role and account type");
      assert.equal(AuthService.isLoginSessionActive(target.id, targetSessionId), true);
    }
  }

  const operator = createUser(`revoke-input-admin-${randomUUID()}`, "admin");
  const operatorSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(operator.id, operatorSessionId, testNow() + 60_000), true);
  const operatorToken = AuthService.generateJwtToken({
    id: operator.id,
    username: operator.username,
    name: operator.username,
    role: "admin",
    account_type: "INTERNAL",
  }, operatorSessionId);
  for (const endpoint of endpoints) {
    for (const invalidId of ["0", "-1", "not-a-number", "9007199254740992"]) {
      const response = await fetch(`${baseUrl}${endpoint(invalidId)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(response.status, 422, `${endpoint(invalidId)} should reject an invalid account id`);
    }

    const targetWithoutSession = createUser(`revoke-no-session-${randomUUID()}`, "staff");
    const missingSession = await fetch(`${baseUrl}${endpoint(targetWithoutSession.id)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${operatorToken}` },
    });
    assert.equal(missingSession.status, 404);
  }
});

test("authentication routes fail closed when session and password services fail", async () => {
  const missingDetailsAccount = createUser(`missing-login-details-${randomUUID()}`, "staff");
  const originalGetUserDetails = AuthService.getUserDetails;
  AuthService.getUserDetails = () => null;
  try {
    const response = await login(missingDetailsAccount.username, missingDetailsAccount.password);
    assert.equal(response.status, 500);
  } finally {
    AuthService.getUserDetails = originalGetUserDetails;
  }

  const claimFailureAccount = createUser(`claim-failure-${randomUUID()}`, "staff");
  const originalClaimLoginSession = AuthService.claimLoginSession;
  AuthService.claimLoginSession = () => {
    throw new Error("Injected account-session claim failure");
  };
  try {
    const response = await login(claimFailureAccount.username, claimFailureAccount.password);
    assert.equal(response.status, 503);
  } finally {
    AuthService.claimLoginSession = originalClaimLoginSession;
  }

  const finalizeFailureAccount = createUser(`login-finalize-failure-${randomUUID()}`, "staff");
  const originalClearFailedLogins = AuthService.clearFailedLogins;
  AuthService.clearFailedLogins = () => {
    throw new Error("Injected login finalization failure");
  };
  try {
    const response = await login(finalizeFailureAccount.username, finalizeFailureAccount.password);
    assert.equal(response.status, 503);
    const activeSession = db.prepare("SELECT session_id FROM account_login_sessions WHERE user_id = ?")
      .get(finalizeFailureAccount.id);
    assert.equal(activeSession, undefined);
  } finally {
    AuthService.clearFailedLogins = originalClearFailedLogins;
  }

  const logoutAccount = createUser(`release-failure-${randomUUID()}`, "staff");
  const logoutResponse = await login(logoutAccount.username, logoutAccount.password);
  assert.equal(logoutResponse.status, 200);
  const logoutResult = await logoutResponse.json() as { token: string };
  const logoutSessionId = JSON.parse(
    Buffer.from(logoutResult.token.split(".")[1], "base64url").toString()
  ).sid as string;
  const originalReleaseLoginSession = AuthService.releaseLoginSession;
  AuthService.releaseLoginSession = () => {
    throw new Error("Injected account-session release failure");
  };
  try {
    const response = await fetch(`${baseUrl}/api/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${logoutResult.token}` },
    });
    assert.equal(response.status, 500);
    assert.equal(AuthService.isLoginSessionActive(logoutAccount.id, logoutSessionId), true);
  } finally {
    AuthService.releaseLoginSession = originalReleaseLoginSession;
    AuthService.releaseLoginSession(logoutAccount.id, logoutSessionId);
  }

  const logoutAllAccount = createUser(`revoke-all-failure-${randomUUID()}`, "staff");
  const logoutAllLogin = await login(logoutAllAccount.username, logoutAllAccount.password);
  assert.equal(logoutAllLogin.status, 200);
  const logoutAllResult = await logoutAllLogin.json() as { token: string };
  const logoutAllSessionId = JSON.parse(
    Buffer.from(logoutAllResult.token.split(".")[1], "base64url").toString()
  ).sid as string;
  const originalRevokeAll = AuthService.revokeAllLoginSessions;
  AuthService.revokeAllLoginSessions = () => {
    throw new Error("Injected all-session revocation failure");
  };
  try {
    const response = await fetch(`${baseUrl}/api/logout-all`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: logoutAllAccount.username, password: logoutAllAccount.password }),
    });
    assert.equal(response.status, 503);
    assert.equal(AuthService.isLoginSessionActive(logoutAllAccount.id, logoutAllSessionId), true);
  } finally {
    AuthService.revokeAllLoginSessions = originalRevokeAll;
    AuthService.releaseLoginSession(logoutAllAccount.id, logoutAllSessionId);
  }

  const passwordAccount = createUser(`password-service-failure-${randomUUID()}`, "staff");
  const passwordLogin = await login(passwordAccount.username, passwordAccount.password);
  assert.equal(passwordLogin.status, 200);
  const passwordResult = await passwordLogin.json() as { token: string };
  const originalChangePassword = AuthService.changePassword;
  AuthService.changePassword = () => {
    throw new Error("Injected password-service failure");
  };
  try {
    const response = await fetch(`${baseUrl}/api/change-password`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${passwordResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ currentPassword: passwordAccount.password, newPassword: "ReplacementPassword#45" }),
    });
    assert.equal(response.status, 503);
    const unchanged = db.prepare("SELECT password FROM users WHERE id = ?").get(passwordAccount.id) as { password: string };
    assert.equal(AuthService.verifyPassword(passwordAccount.password, unchanged.password), true);
  } finally {
    AuthService.changePassword = originalChangePassword;
  }

  const administrator = createUser(`revoke-service-failure-admin-${randomUUID()}`, "admin");
  const administratorSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(administrator.id, administratorSessionId, testNow() + 60_000), true);
  const target = createUser(`revoke-service-failure-target-${randomUUID()}`, "staff");
  const targetSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(target.id, targetSessionId, testNow() + 60_000), true);
  const administratorToken = AuthService.generateJwtToken({
    id: administrator.id,
    username: administrator.username,
    name: administrator.username,
    role: "admin",
    account_type: "INTERNAL",
  }, administratorSessionId);
  const originalRevokeLoginSession = AuthService.revokeLoginSession;
  AuthService.revokeLoginSession = () => {
    throw new Error("Injected administrator session-revocation failure");
  };
  try {
    const response = await fetch(`${baseUrl}/api/auth/sessions/${target.id}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${administratorToken}` },
    });
    assert.equal(response.status, 500);
    assert.equal(AuthService.isLoginSessionActive(target.id, targetSessionId), true);
  } finally {
    AuthService.revokeLoginSession = originalRevokeLoginSession;
    AuthService.releaseLoginSession(target.id, targetSessionId);
    AuthService.releaseLoginSession(administrator.id, administratorSessionId);
  }

  const auditAdministrator = createUser(`revoke-audit-failure-admin-${randomUUID()}`, "admin");
  const auditAdministratorSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(auditAdministrator.id, auditAdministratorSessionId, testNow() + 60_000), true);
  const auditTarget = createUser(`revoke-audit-failure-target-${randomUUID()}`, "staff");
  const auditTargetSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(auditTarget.id, auditTargetSessionId, testNow() + 60_000), true);
  const auditAdministratorToken = AuthService.generateJwtToken({
    id: auditAdministrator.id,
    username: auditAdministrator.username,
    name: auditAdministrator.username,
    role: "admin",
    account_type: "INTERNAL",
  }, auditAdministratorSessionId);
  db.exec(`
    CREATE TRIGGER reject_session_revocation_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.action = 'REVOKE_LOGIN_SESSION'
    BEGIN SELECT RAISE(ABORT, 'Injected administrator audit failure'); END;
  `);
  try {
    const response = await fetch(`${baseUrl}/api/auth/sessions/${auditTarget.id}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auditAdministratorToken}` },
    });
    assert.equal(response.status, 500);
    assert.equal(AuthService.isLoginSessionActive(auditTarget.id, auditTargetSessionId), true);
    const auditEntry = db.prepare(`
      SELECT id FROM audit_logs
      WHERE action = 'REVOKE_LOGIN_SESSION' AND entityId = ?
    `).get(String(auditTarget.id));
    assert.equal(auditEntry, undefined);
  } finally {
    db.exec("DROP TRIGGER reject_session_revocation_audit;");
    AuthService.releaseLoginSession(auditTarget.id, auditTargetSessionId);
    AuthService.releaseLoginSession(auditAdministrator.id, auditAdministratorSessionId);
  }
});

test("authentication reports account lookup and password persistence failures as service errors", async () => {
  const account = createUser(`auth-database-failure-${randomUUID()}`, "staff");
  const originalFindUser = AuthService.findUserByUsernameOrPhone;
  AuthService.findUserByUsernameOrPhone = () => {
    throw new Error("Injected account lookup failure");
  };
  try {
    const loginResponse = await login(account.username, account.password);
    assert.equal(loginResponse.status, 503);
    assert.deepEqual(await loginResponse.json(), {
      success: false,
      message: "Không thể xác minh thông tin đăng nhập. Vui lòng thử lại.",
    });

    const logoutAllResponse = await fetch(`${baseUrl}/api/auth/logout-all`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: account.username, password: account.password, deviceId: testDeviceId }),
    });
    assert.equal(logoutAllResponse.status, 503);
  } finally {
    AuthService.findUserByUsernameOrPhone = originalFindUser;
  }

  const passwordAccount = createUser(`auth-password-database-failure-${randomUUID()}`, "staff");
  const loginResponse = await login(passwordAccount.username, passwordAccount.password);
  assert.equal(loginResponse.status, 200);
  const loginResult = await loginResponse.json() as { token: string };
  const sessionId = JSON.parse(
    Buffer.from(loginResult.token.split(".")[1], "base64url").toString()
  ).sid as string;
  db.exec(`
    CREATE TRIGGER reject_test_password_update
    BEFORE UPDATE OF password ON users
    WHEN OLD.id = ${passwordAccount.id}
    BEGIN SELECT RAISE(ABORT, 'Injected password update failure'); END;
  `);
  try {
    const response = await fetch(`${baseUrl}/api/change-password`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${loginResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        currentPassword: passwordAccount.password,
        newPassword: "ReplacementPassword#45",
      }),
    });
    assert.equal(response.status, 503);
    const unchanged = db.prepare("SELECT password FROM users WHERE id = ?")
      .get(passwordAccount.id) as { password: string };
    assert.equal(AuthService.verifyPassword(passwordAccount.password, unchanged.password), true);
    assert.equal(AuthService.isLoginSessionActive(passwordAccount.id, sessionId), true);
  } finally {
    db.exec("DROP TRIGGER reject_test_password_update;");
    AuthService.releaseLoginSession(passwordAccount.id, sessionId);
  }
});

test("logout and administrative revocation disconnect only the intended user sessions", async () => {
  const disconnected: string[] = [];
  const auditNotifications: Array<{ room: string; event: string; payload: unknown }> = [];
  const createSocket = (label: string, userId: number, sessionId: string) => ({
    request: { session: { user: { id: userId } }, sessionID: sessionId },
    disconnect: (_close: boolean) => disconnected.push(label),
  });
  const createIo = (socketMap: Map<string, ReturnType<typeof createSocket>>) => ({
    sockets: { sockets: socketMap },
    to: (room: string) => ({
      emit: (event: string, payload: unknown) => auditNotifications.push({ room, event, payload }),
    }),
  });
  const user = createUser(`socket-logout-${randomUUID()}`, "staff");
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60_000), true);
  sessions.set(sessionId, {
    user: { id: user.id, username: user.username, role: "staff", account_type: "INTERNAL" },
  });
  const otherSessionId = randomUUID();
  const otherUser = createUser(`socket-other-${randomUUID()}`, "staff");
  app.set("io", createIo(new Map([
    ["matching", createSocket("matching", user.id, sessionId)],
    ["other-session", createSocket("other-session", user.id, otherSessionId)],
    ["other-user", createSocket("other-user", otherUser.id, randomUUID())],
  ])));

  try {
    const logoutResponse = await fetch(`${baseUrl}/api/logout`, {
      method: "POST",
      headers: { "x-test-session-id": sessionId },
    });
    assert.equal(logoutResponse.status, 200);
    assert.deepEqual(disconnected, ["matching"]);

    const target = createUser(`socket-revoke-target-${randomUUID()}`, "staff");
    const targetSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(target.id, targetSessionId, testNow() + 60_000), true);
    const administrator = createUser(`socket-revoke-admin-${randomUUID()}`, "admin");
    const administratorSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(administrator.id, administratorSessionId, testNow() + 60_000), true);
    const administratorToken = AuthService.generateJwtToken({
      id: administrator.id,
      username: administrator.username,
      name: administrator.username,
      role: "admin",
      account_type: "INTERNAL",
    }, administratorSessionId);
    app.set("io", createIo(new Map([
      ["target-session", createSocket("target-session", target.id, targetSessionId)],
      ["target-other-session", createSocket("target-other-session", target.id, randomUUID())],
      ["unrelated-user", createSocket("unrelated-user", otherUser.id, randomUUID())],
    ])));

    const revokeResponse = await fetch(`${baseUrl}/api/auth/sessions/${target.id}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${administratorToken}` },
    });
    assert.equal(revokeResponse.status, 200);
    assert.deepEqual(disconnected, ["matching", "target-session", "target-other-session"]);
    assert.equal(auditNotifications.length, 1);
    assert.equal(auditNotifications[0].room, "audit_viewers");
    assert.equal(auditNotifications[0].event, "activity_log_created");
    assert.equal(typeof (auditNotifications[0].payload as { id?: unknown }).id, "string");

    const logoutAllAccount = createUser(`socket-logout-all-${randomUUID()}`, "staff");
    const logoutAllSessionId = randomUUID();
    assert.equal(AuthService.claimLoginSession(logoutAllAccount.id, logoutAllSessionId, testNow() + 60_000), true);
    app.set("io", createIo(new Map([
      ["logout-all-first", createSocket("logout-all-first", logoutAllAccount.id, logoutAllSessionId)],
      ["logout-all-second", createSocket("logout-all-second", logoutAllAccount.id, logoutAllSessionId)],
      ["logout-all-unrelated", createSocket("logout-all-unrelated", otherUser.id, randomUUID())],
    ])));
    const logoutAllResponse = await fetch(`${baseUrl}/api/logout-all`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: logoutAllAccount.username, password: logoutAllAccount.password }),
    });
    assert.equal(logoutAllResponse.status, 200);
    assert.deepEqual(disconnected, ["matching", "target-session", "target-other-session", "logout-all-first", "logout-all-second"]);
  } finally {
    app.set("io", undefined);
  }
});

test("login rotates a same-account browser session and disconnects only its sockets", async () => {
  const account = createUser(`session-replacement-${randomUUID()}`, "staff");
  const previousSessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(account.id, previousSessionId, testNow() + 60_000), true);
  sessions.set(previousSessionId, {
    user: {
      id: account.id,
      username: account.username,
      name: account.username,
      role: "staff",
      account_type: "INTERNAL",
    },
  });
  const disconnected: string[] = [];
  const otherSessionId = randomUUID();
  app.set("io", {
    sockets: {
      sockets: new Map([
        ["replaced", {
          request: { session: { user: { id: account.id } }, sessionID: previousSessionId },
          disconnect: () => disconnected.push("replaced"),
        }],
        ["other-session", {
          request: { session: { user: { id: account.id } }, sessionID: otherSessionId },
          disconnect: () => disconnected.push("other-session"),
        }],
      ]),
    },
  });

  try {
    const response = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-test-session-id": previousSessionId,
      },
      body: JSON.stringify({ username: account.username, password: account.password, deviceId: testDeviceId }),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as { token: string };
    const nextSessionId = JSON.parse(
      Buffer.from(result.token.split(".")[1], "base64url").toString()
    ).sid as string;
    assert.notEqual(nextSessionId, previousSessionId);
    assert.equal(AuthService.isLoginSessionActive(account.id, nextSessionId), true);
    assert.equal(AuthService.isLoginSessionActive(account.id, previousSessionId), false);
    assert.deepEqual(disconnected, ["replaced"]);
  } finally {
    app.set("io", undefined);
  }
});

test("authentication remains available when audit persistence fails and identity falls back to its session", async () => {
  db.exec(`
    CREATE TRIGGER reject_failed_auth_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.action = 'Đăng nhập thất bại'
    BEGIN SELECT RAISE(ABORT, 'Injected failed-login audit failure'); END;
    CREATE TRIGGER reject_successful_auth_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.action = 'Đăng nhập thành công'
    BEGIN SELECT RAISE(ABORT, 'Injected successful-login audit failure'); END;
  `);

  try {
    const failedLogin = await login(`missing-user-${randomUUID()}`, "IncorrectPassword#42");
    assert.equal(failedLogin.status, 401);

    const account = createUser(`audit-failure-login-${randomUUID()}`, "staff");
    const successfulLogin = await login(account.username, account.password);
    assert.equal(successfulLogin.status, 200);
    const result = await successfulLogin.json() as { token: string };
    const sessionId = JSON.parse(
      Buffer.from(result.token.split(".")[1], "base64url").toString()
    ).sid as string;
    assert.equal(AuthService.isLoginSessionActive(account.id, sessionId), true);

    const originalGetUserDetails = AuthService.getUserDetails;
    AuthService.getUserDetails = () => null;
    try {
      const identity = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${result.token}` },
      });
      assert.equal(identity.status, 200);
      const identityResult = await identity.json() as { success: boolean; user: { id: number } };
      assert.equal(identityResult.success, true);
      assert.equal(identityResult.user.id, account.id);
    } finally {
      AuthService.getUserDetails = originalGetUserDetails;
    }
  } finally {
    db.exec("DROP TRIGGER reject_failed_auth_audit; DROP TRIGGER reject_successful_auth_audit;");
  }
});

test("login rate limiting is shared across public authentication aliases", async () => {
  const clientIp = "198.51.100.42";
  const endpoints = ["/api/login", "/api/auth/auth/login"];
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const response = await fetch(`${baseUrl}${endpoints[attempt % endpoints.length]}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": clientIp,
      },
      body: JSON.stringify({ username: {}, password: [] }),
    });
    assert.equal(response.status, 401, `failed login attempt ${attempt} should be processed`);
  }

  const limitedResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": clientIp,
    },
    body: JSON.stringify({ username: {}, password: [] }),
  });
  assert.equal(limitedResponse.status, 429);
  const limitedBody = await limitedResponse.json() as { success: boolean; message: string };
  assert.equal(limitedBody.success, false);
  assert.match(limitedBody.message, /Quá nhiều lần đăng nhập sai/);
});
