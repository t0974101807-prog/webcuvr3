import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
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

const [{ default: db }, { default: payrollRouter }, { AuthService }, { config }] = await Promise.all([
  import("../../db/database"),
  import("./payroll.routes"),
  import("../auth/auth.service"),
  import("../../config/env"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType: string, salary = 45_000_000) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, salary)
    VALUES (?, 'unused-test-hash', ?, ?, ?, ?)
  `).run(username, username, role, accountType, salary);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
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

test("reading payroll and changing evaluations do not rewrite a saved payslip snapshot", async () => {
  const month = 10;
  const year = 2099;
  const insert = db.prepare(`
    INSERT INTO monthly_payrolls (
      user_id, month, year, staff_code, title, branch, working_days, dependents,
      gross, insurance, tax, net, food_allowance, gas_allowance, phone_allowance,
      other_benefits, bonus, violations, total_salary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    internalEmployee.id, month, year, "SNAP-01", "Saved title", "Saved branch", 21, 1,
    40_000_000, 1_234_000, 2_345_000, 35_421_000, 100_000, 200_000, 300_000,
    400_000, 500_000, 600_000, 40_600_000,
  );
  const payrollId = Number(insert.lastInsertRowid);
  db.prepare("UPDATE users SET salary = ? WHERE id = ?").run(99_000_000, internalEmployee.id);

  const response = await fetch(`${baseUrl}/api/monthly-payrolls?month=${month}&year=${year}`, {
    headers: authHeader(accountant.token),
  });
  const records = await response.json() as Array<Record<string, unknown>>;
  const record = records.find((item) => item.id === payrollId);

  assert.equal(response.status, 200);
  assert.equal(record?.gross, 40_000_000);
  assert.equal(record?.insurance, 1_234_000);
  assert.equal(record?.tax, 2_345_000);
  assert.equal(record?.net, 35_421_000);
  assert.equal(record?.staff_code, "SNAP-01");
  assert.equal(record?.title, "Saved title");
  assert.equal(record?.branch, "Saved branch");

  const evaluationResponse = await fetch(`${baseUrl}/api/evaluations`, {
    method: "POST",
    headers: { ...authHeader(accountant.token), "content-type": "application/json" },
    body: JSON.stringify({
      user_id: internalEmployee.id,
      month,
      year,
      rating: "A",
      bonus_amount: 900_000,
      target_type: "personnel",
    }),
  });
  assert.equal(evaluationResponse.status, 200);

  const saved = db.prepare("SELECT gross, insurance, tax, net, bonus FROM monthly_payrolls WHERE id = ?").get(payrollId) as Record<string, number>;
  assert.deepEqual(saved, {
    gross: 40_000_000,
    insurance: 1_234_000,
    tax: 2_345_000,
    net: 35_421_000,
    bonus: 500_000,
  });
});

test("payslip email is finance-restricted and does not send when SMTP is unavailable", async () => {
  const unauthorized = await fetch(`${baseUrl}/api/monthly-payrolls/1/email`, {
    method: "POST",
    headers: { ...authHeader(internalEmployee.token), "content-type": "application/json" },
  });
  assert.equal(unauthorized.status, 403);

  db.prepare("UPDATE users SET email = ? WHERE id = ?").run("employee@example.test", internalEmployee.id);
  const payroll = db.prepare(`
    INSERT INTO monthly_payrolls (user_id, month, year, gross, insurance, tax, net)
    VALUES (?, 9, 2099, 1, 0, 0, 1)
  `).run(internalEmployee.id);
  const originalSmtp = {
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
    const unavailable = await fetch(`${baseUrl}/api/monthly-payrolls/${payroll.lastInsertRowid}/email`, {
      method: "POST",
        headers: { ...authHeader(accountant.token), "content-type": "application/json" },
        body: JSON.stringify({ pdfBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64") }),
      });
    assert.equal(unavailable.status, 503);
  } finally {
    config.SMTP_HOST = originalSmtp.host;
    config.SMTP_USER = originalSmtp.user;
    config.SMTP_PASSWORD = originalSmtp.password;
    config.SMTP_FROM = originalSmtp.from;
  }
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
