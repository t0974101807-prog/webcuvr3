import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-hr-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { default: hrmRouter },
  { SharedDirectoryService },
  { AuthService },
] = await Promise.all([
  import("../../db/database"),
  import("./hrm.routes"),
  import("../../application/services/sharedDirectory.service"),
  import("../auth/auth.service"),
]);

function createUser(username: string, role: string, accountType = "INTERNAL") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, salary, bonus)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(username, "unused-test-hash", username, role, accountType, "45000000", "5000000");
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, Date.now() + 60_000), true);
  const token = AuthService.generateJwtToken({ id, username, name: username, role, account_type: accountType }, sessionId);
  return { id, token };
}

const hrAdmin = createUser("hr-access-test-admin", "hr_admin");
const controller = createUser("hr-access-test-controller", "controller");
createUser("hr-access-test-staff", "lawyer");
createUser("hr-access-test-customer", "user", "CUSTOMER");
createUser("hr-access-test-partner", "lawyer", "PARTNER");
createUser("hr-access-test-admin-role", "admin");

const emittedEvents: string[] = [];
const app = express();
app.use(express.json());
app.use("/api/hr", hrmRouter);
app.set("io", { emit: (event: string) => emittedEvents.push(event) });
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("HR-only employee listing never exposes salary or bonus", async () => {
  for (const path of ["/api/hr/employees", "/api/hr/employees?limit=100"]) {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${hrAdmin.token}` },
    });
    const result = await response.json() as { data: Array<Record<string, unknown>> };

    assert.equal(response.status, 200);
    assert.ok(result.data.length > 0);
    assert.equal(result.data.some(employee => "salary" in employee || "bonus" in employee), false);
  }
});

test("payroll-authorized employee listing retains salary and bonus", async () => {
  const response = await fetch(`${baseUrl}/api/hr/employees?limit=100`, {
    headers: { Authorization: `Bearer ${controller.token}` },
  });
  const result = await response.json() as { data: Array<Record<string, unknown>> };

  assert.equal(response.status, 200);
  assert.ok(result.data.some(employee => employee.username === "hr-access-test-staff" && employee.salary === "45000000" && employee.bonus === "5000000"));
});

test("HR-only role is denied payroll API access", async () => {
  const response = await fetch(`${baseUrl}/api/hr/payroll`, {
    headers: { Authorization: `Bearer ${hrAdmin.token}` },
  });

  assert.equal(response.status, 403);
});

test("HR-only account creation rejects privileged roles and limits finance fields", async () => {
  const forbiddenResponse = await fetch(`${baseUrl}/api/hr/employees`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${hrAdmin.token}` },
    body: JSON.stringify({
      username: "hr-access-test-forbidden",
      name: "Forbidden Director",
      role: "director",
      email: "forbidden@example.test",
      password: "ValidPass1!",
    }),
  });
  assert.equal(forbiddenResponse.status, 403);
  assert.equal(db.prepare("SELECT id FROM users WHERE username = ?").get("hr-access-test-forbidden"), undefined);

  const response = await fetch(`${baseUrl}/api/hr/employees`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${hrAdmin.token}` },
    body: JSON.stringify({
      username: "hr-access-test-created",
      name: "Created HR Staff",
      role: "lawyer",
      email: "created@example.test",
      password: "ValidPass1!",
      branch: "Hà Nội",
      salary: "90000000",
      bonus: "7000000",
    }),
  });
  const result = await response.json() as { id: number };
  const created = db.prepare("SELECT role, account_type, branch, salary, bonus FROM users WHERE id = ?").get(result.id) as any;

  assert.equal(response.status, 200);
  assert.deepEqual(created, {
    role: "lawyer",
    account_type: "INTERNAL",
    branch: "Chi nhánh Hà Nội",
    salary: "0",
    bonus: "0",
  });
  assert.ok(emittedEvents.includes("users_updated"));
  assert.ok(emittedEvents.includes("hrm_updated"));
});

test("HR and personnel directories use the same internal staff population", () => {
  const staffIds = SharedDirectoryService.listStaff().map(person => String(person.id)).sort();
  const personnelIds = SharedDirectoryService.listPersonnel().map(person => String(person.id)).sort();
  const customerId = (db.prepare("SELECT id FROM users WHERE username = ?").get("hr-access-test-customer") as { id: number }).id;
  const partnerId = (db.prepare("SELECT id FROM users WHERE username = ?").get("hr-access-test-partner") as { id: number }).id;
  const adminId = (db.prepare("SELECT id FROM users WHERE username = ?").get("hr-access-test-admin-role") as { id: number }).id;

  assert.deepEqual(staffIds, personnelIds);
  assert.equal(staffIds.includes(String(customerId)), false);
  assert.equal(staffIds.includes(String(partnerId)), false);
  assert.equal(staffIds.includes(String(adminId)), false);
});
