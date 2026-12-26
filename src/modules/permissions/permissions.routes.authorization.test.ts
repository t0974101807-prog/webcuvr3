import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-department-permissions-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { AuthService }, { default: permissionsRouter }] = await Promise.all([
  import("../../db/database"),
  import("../auth/auth.service"),
  import("./permissions.routes"),
]);

function insertUser(username: string, role: string) {
  db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused', ?, ?, 'INTERNAL')
  `).run(username, username, role);
  return db.prepare("SELECT id, username, name, role FROM users WHERE username = ?").get(username) as {
    id: number;
    username: string;
    name: string;
    role: string;
  };
}

const admin = insertUser("department-admin", "admin");
const lawyer = insertUser("department-lawyer", "lawyer");

function createToken(user: typeof admin) {
  const sessionId = `department-session-${user.id}-${randomBytes(8).toString("hex")}`;
  assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60_000), true);
  return AuthService.generateJwtToken({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  }, sessionId);
}

const adminToken = createToken(admin);
const lawyerToken = createToken(lawyer);

const app = express();
app.use(express.json());
app.use("/api", permissionsRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(() => {
  server.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

const validPermissions = {
  ban_giam_doc: {
    label: "Ban Giám đốc",
    permissions: { litigation: false, advisory: false, external_rep: false, in_house: false, arbitration: false, reports_finance: false, expense_approvals: false, user_management: false, hr_recruitment: false, news_editor: false },
  },
  phong_van_hanh: {
    label: "Phòng Vận hành",
    permissions: { litigation: false, advisory: false, external_rep: false, in_house: false, arbitration: false, reports_finance: true, expense_approvals: false, user_management: false, hr_recruitment: true, news_editor: true },
  },
};

test("department permissions require authentication", async () => {
  const response = await fetch(`${baseUrl}/api/department-permissions`);
  assert.equal(response.status, 401);
});

test("department permissions reject ordinary internal roles", async () => {
  const response = await fetch(`${baseUrl}/api/department-permissions`, {
    headers: { Authorization: `Bearer ${lawyerToken}` },
  });
  assert.equal(response.status, 403);
});

test("admin can persist department permissions and executive rights stay enabled", async () => {
  const response = await fetch(`${baseUrl}/api/department-permissions`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ permissions: validPermissions }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.success, true);
  assert.equal(payload.permissions.ban_giam_doc.permissions.litigation, true);
  assert.equal(payload.permissions.ban_giam_doc.permissions.user_management, true);

  const readResponse = await fetch(`${baseUrl}/api/department-permissions`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(readResponse.status, 200);
  const readPayload = await readResponse.json();
  assert.equal(readPayload.permissions.phong_van_hanh.permissions.reports_finance, true);
});

test("department permissions reject unknown departments and modules", async () => {
  const unknownDepartment = await fetch(`${baseUrl}/api/department-permissions`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ permissions: { unknown_department: { label: "Unknown", permissions: {} } } }),
  });
  assert.equal(unknownDepartment.status, 422);

  const unknownModule = await fetch(`${baseUrl}/api/department-permissions`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ permissions: { phong_van_hanh: { label: "Phòng Vận hành", permissions: { unknown_module: true } } } }),
  });
  assert.equal(unknownModule.status, 422);
});
