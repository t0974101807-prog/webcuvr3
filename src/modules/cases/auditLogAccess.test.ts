import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-audit-access-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { AuthService },
  { default: casesRouter },
  { default: usersRouter },
  { TrashService },
  { canViewAuditLogs, requireInternalAuditLogWrite, requireAuditLogAccess, requireInternalRoleAccess },
  { canMonitorSystem, requireSystemMonitorAccess },
] = await Promise.all([
  import("../../db/database"),
  import("../auth/auth.service"),
  import("./cases.routes"),
  import("../users/users.routes"),
  import("../../services/trash.service"),
  import("./auditLogAccess"),
  import("../system/systemAccess"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType: string) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, ?, ?, ?, ?)
  `).run(username, "unused-test-hash", username, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken(
    { id, username, name: username, role, account_type: accountType },
    sessionId,
  );
  return { id, username, sessionId, token };
}

const customer = createUser("audit-access-customer", "client", "CUSTOMER");
const customerAdmin = createUser("audit-access-customer-admin", "admin", "CUSTOMER");
const admin = createUser("audit-access-admin", "admin", "INTERNAL");
const controller = createUser("audit-access-controller", "controller", "INTERNAL");
const app = express();
app.use(express.json());
app.use("/api", casesRouter);
app.use("/api", usersRouter);
app.get("/api/test-system-monitoring/status", requireSystemMonitorAccess, (_req, res) => {
  res.json({ ok: true });
});
app.get("/api/test-audit-view/status", requireAuditLogAccess, (_req, res) => {
  res.json({ ok: true });
});
app.get("/api/test-privileged/status", requireInternalRoleAccess("admin", "director", "controller"), (_req, res) => {
  res.json({ ok: true });
});
app.post("/api/test-audit-log-write", requireInternalAuditLogWrite, (req, res) => {
  res.json({ actor: (req as any).auditLogActor });
});
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  TrashService.setSocketServer(null);
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

async function requestAs(user: { token: string }, route: string) {
  return fetch(`${baseUrl}/api/${route}`, {
    headers: { authorization: `Bearer ${user.token}` },
  });
}

async function postAs(user: { token: string }, route: string, body: unknown) {
  return fetch(`${baseUrl}/api/${route}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + user.token,
    },
    body: JSON.stringify(body),
  });
}

test("authenticated accounts are authorized for the audit log room", () => {
  assert.equal(canViewAuditLogs({ role: "admin", account_type: "INTERNAL" }), true);
  assert.equal(canViewAuditLogs({ role: "controller", account_type: "INTERNAL" }), true);
  assert.equal(canViewAuditLogs({ role: "client", account_type: "CUSTOMER" }), true);
  assert.equal(canViewAuditLogs({ role: "admin", account_type: "CUSTOMER" }), true);
  assert.equal(canViewAuditLogs({ role: "lawyer", account_type: "INTERNAL" }), true);
  assert.equal(canViewAuditLogs(null), false);
});

test("system monitoring privilege is based on role, not editable identity text", () => {
  assert.equal(canMonitorSystem({ role: "manager", account_type: "INTERNAL" }), true);
  assert.equal(canMonitorSystem({
    role: "staff",
    account_type: "INTERNAL",
    username: "admin-pretender",
    name: "Director Admin",
  }), false);
  assert.equal(canMonitorSystem({ role: "admin", account_type: "CUSTOMER" }), false);
});

test("privileged role access requires an internal account and current database role", async () => {
  assert.equal((await requestAs(customerAdmin, "test-privileged/status")).status, 403);
  assert.equal((await requestAs(customer, "test-privileged/status")).status, 403);
  assert.equal((await requestAs(admin, "test-privileged/status")).status, 200);
  assert.equal((await requestAs(controller, "test-privileged/status")).status, 200);

  const downgraded = createUser("audit-access-role-downgrade", "admin", "INTERNAL");
  db.prepare("UPDATE users SET role = 'staff' WHERE id = ?").run(downgraded.id);
  assert.equal(AuthService.isLoginSessionActive(downgraded.id, downgraded.sessionId), true);
  assert.equal((await requestAs(downgraded, "test-privileged/status")).status, 403);
});

test("all authenticated accounts can read organization-wide audit and activity logs", async () => {
  for (const route of ["audit-logs", "activity-logs", "system/activity-logs"]) {
    const response = await requestAs(customer, route);
    assert.equal(response.status, 200, `${route} must allow authenticated customer accounts`);
  }
});

test("activity-log API does not expose an IP address as an entity ID", async () => {
  db.prepare(`
    INSERT INTO activity_logs (username, action_type, module_name, description, ip_address)
    VALUES (?, ?, ?, ?, ?)
  `).run("activity-log-mapping-test", "UPDATE", "KHÁCH HÀNG", "UPDATE /api/clients/:id", "192.0.2.10");

  const response = await requestAs(admin, "system/activity-logs");
  assert.equal(response.status, 200);
  const body = await response.json() as { success: boolean; data: Array<{ entityId: string; details: { ipAddress: string } }> };
  assert.equal(body.success, true);
  assert.equal(body.data[0].entityId, "");
  assert.equal(body.data[0].details.ipAddress, "192.0.2.10");
});

test("all authenticated internal roles retain access to audit logs", async () => {
  for (const user of [admin, controller, createUser("audit-access-lawyer", "lawyer", "INTERNAL")]) {
    for (const route of ["audit-logs", "activity-logs", "system/activity-logs"]) {
      const response = await requestAs(user, route);
      assert.equal(response.status, 200, `${route} must remain available to internal audit viewers`);
    }
  }
});

test("changing an account's type revokes its active session", async () => {
  const target = createUser("audit-access-downgrade", "controller", "INTERNAL");
  const response = await fetch(`${baseUrl}/api/users/${target.id}`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${admin.token}`,
    },
    body: JSON.stringify({ account_type: "CUSTOMER" }),
  });

  assert.equal(response.status, 200);
  assert.equal(AuthService.isLoginSessionActive(target.id, target.sessionId), false);
  const staleTokenResponse = await requestAs(target, "audit-logs");
  assert.equal(staleTokenResponse.status, 401);

  const staleClaimsSession = randomUUID();
  assert.equal(AuthService.claimLoginSession(target.id, staleClaimsSession, testNow() + 60_000), true);
  const staleClaimsToken = AuthService.generateJwtToken(
    { id: target.id, username: target.username, name: target.username, role: "controller", account_type: "INTERNAL" },
    staleClaimsSession,
  );
  const staleClaimsResponse = await fetch(`${baseUrl}/api/audit-logs`, {
    headers: { authorization: `Bearer ${staleClaimsToken}` },
  });
  assert.equal(staleClaimsResponse.status, 200);
});

test("only current internal accounts can write audit logs and actor identity comes from the database", async () => {
  const denied = await postAs(customer, "test-audit-log-write", { user: "Forged Actor", role: "admin" });
  assert.equal(denied.status, 403);

  const allowed = await postAs(admin, "test-audit-log-write", { user: "Forged Actor", role: "admin" });
  assert.equal(allowed.status, 200);
  const result = await allowed.json() as { actor: { name: string; role: string } };
  assert.equal(result.actor.name, admin.username);
  assert.equal(result.actor.role, "admin");

  const downgraded = createUser("audit-access-writer-downgrade", "admin", "INTERNAL");
  db.prepare("UPDATE users SET account_type = 'CUSTOMER' WHERE id = ?").run(downgraded.id);
  const staleClaimsResponse = await postAs(downgraded, "test-audit-log-write", { action: "forged" });
  assert.equal(staleClaimsResponse.status, 403);
});

test("system monitoring stays role-gated while authenticated users can view audit logs", async () => {
  const customerResponse = await requestAs(customer, "test-system-monitoring/status");
  assert.equal(customerResponse.status, 403);

  const staffResponse = await requestAs(createUser("audit-access-staff", "staff", "INTERNAL"), "test-system-monitoring/status");
  assert.equal(staffResponse.status, 403);

  const adminResponse = await requestAs(admin, "test-system-monitoring/status");
  assert.equal(adminResponse.status, 200);

  const staffAuditResponse = await requestAs(createUser("audit-access-audit-staff", "staff", "INTERNAL"), "test-audit-view/status");
  assert.equal(staffAuditResponse.status, 200);
});

test("audit socket notifications use the authenticated audit room and contain only the log id", () => {
  const emissions: Array<{ room: string; event: string; payload: Record<string, unknown> }> = [];
  TrashService.setSocketServer({
    to(room: string) {
      return {
        emit(event: string, payload: Record<string, unknown>) {
          emissions.push({ room, event, payload });
        },
      };
    },
  });

  TrashService.logAudit({
    id: "audit-room-test-id",
    action: "CREATE_RECORD",
    entityType: "erp_records",
    entityId: "private-case-id",
    performedBy: "Audit Test",
    performedAt: new Date().toISOString(),
    result: "SUCCESS",
    details: { clientPhone: "PRIVATE_SENTINEL" },
  });

  assert.deepEqual(emissions, [{
    room: "audit_viewers",
    event: "activity_log_created",
    payload: { id: "audit-room-test-id" },
  }]);
});
