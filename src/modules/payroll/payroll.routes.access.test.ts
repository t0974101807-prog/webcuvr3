import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-payroll-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: payrollRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./payroll.routes"),
  import("../auth/auth.service"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType: string, salary = 45_000_000) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, salary)
    VALUES (?, 'unused-test-hash', ?, ?, ?, ?)
  `).run(username, username, role, accountType, salary);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, Date.now() + 60_000), true);
  const token = AuthService.generateJwtToken({ id, username, name: username, role, account_type: accountType }, sessionId);
  return { id, token };
}

const accountant = createUser("payroll-access-accountant", "accountant", "INTERNAL");
const controller = createUser("payroll-access-controller", "controller", "INTERNAL");
const internalEmployee = createUser("payroll-access-internal-staff", "lawyer", "INTERNAL");
const externalAdminRole = createUser("payroll-access-external-lawyer", "lawyer", "CUSTOMER");

const app = express();
app.use(express.json());
app.use("/api", payrollRouter);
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

function authHeader(token: string) {
  return { authorization: `Bearer ${token}` };
}

test("payroll staff directory excludes external accounts", async () => {
  const response = await fetch(`${baseUrl}/api/staff-directory`, { headers: authHeader(accountant.token) });
  const staff = await response.json() as Array<{ id: number }>;

  assert.equal(response.status, 200);
  assert.ok(staff.some(employee => employee.id === internalEmployee.id));
  assert.equal(staff.some(employee => employee.id === externalAdminRole.id), false);
});

test("payroll and personnel evaluations cannot target an external account", async () => {
  const monthlyPayrollResponse = await fetch(`${baseUrl}/api/monthly-payrolls`, {
    method: "POST",
    headers: { ...authHeader(accountant.token), "content-type": "application/json" },
    body: JSON.stringify({ user_id: externalAdminRole.id, month: 11, year: 2026, total_salary: 1 }),
  });
  const payrollUpsertResponse = await fetch(`${baseUrl}/api/payroll/upsert`, {
    method: "POST",
    headers: { ...authHeader(accountant.token), "content-type": "application/json" },
    body: JSON.stringify({ employee_id: externalAdminRole.id, month: 11, year: 2026 }),
  });
  const evaluationResponse = await fetch(`${baseUrl}/api/evaluations`, {
    method: "POST",
    headers: { ...authHeader(accountant.token), "content-type": "application/json" },
    body: JSON.stringify({ user_id: externalAdminRole.id, month: 11, year: 2026, rating: "A", bonus_amount: 1 }),
  });
  const qcResponse = await fetch(`${baseUrl}/api/qc-records`, {
    method: "POST",
    headers: { ...authHeader(controller.token), "content-type": "application/json" },
    body: JSON.stringify({ user_id: externalAdminRole.id, rule_code: "TEST", month: 11, year: 2026 }),
  });

  assert.equal(monthlyPayrollResponse.status, 422);
  assert.equal(payrollUpsertResponse.status, 400);
  assert.equal(evaluationResponse.status, 422);
  assert.equal(qcResponse.status, 422);
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM monthly_payrolls WHERE user_id = ?").get(externalAdminRole.id) as { count: number }).count,
    0,
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM hr_payrolls WHERE employee_id = ?").get(String(externalAdminRole.id)) as { count: number }).count,
    0,
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM evaluations WHERE user_id = ?").get(externalAdminRole.id) as { count: number }).count,
    0,
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM qc_records WHERE user_id = ?").get(externalAdminRole.id) as { count: number }).count,
    0,
  );
});
