import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import jwt from "jsonwebtoken";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-report-export-test-"));
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { config }, { default: reportsRouter }] = await Promise.all([
  import("../../db/database"),
  import("../../config/env"),
  import("./report.routes"),
]);

const userId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES ('report-admin', 'unused-test-hash', 'Report Admin', 'admin', 'INTERNAL')
`).run().lastInsertRowid);
const sessionId = randomUUID();
db.prepare("INSERT INTO account_login_sessions (user_id, session_id, expires_at) VALUES (?, ?, ?)")
  .run(userId, sessionId, testNow() + 60_000);
const token = jwt.sign({
  id: userId,
  username: "report-admin",
  name: "Report Admin",
  role: "admin",
  account_type: "INTERNAL",
  sid: sessionId,
}, config.SESSION_SECRET);

const app = express();
app.use("/api/reports", reportsRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}/api/reports`;

const reportDate = "2020-03-10";
const beforeCutoff = "2020-03-10T09:30:00.000Z";
const afterCutoff = "2020-03-10T10:30:00.000Z";

db.prepare(`
  INSERT INTO payment_transactions
    (id, amount, transaction_time, transaction_id, status, created_at)
  VALUES (?, ?, ?, ?, 'Matched', ?), (?, ?, ?, ?, 'Matched', ?)
`).run("TX-BEFORE", 100, beforeCutoff, "BANK-BEFORE", beforeCutoff,
  "TX-AFTER", 200, afterCutoff, "BANK-AFTER", afterCutoff);
db.prepare(`
  INSERT INTO voip_calls (id, phone, type, duration, timestamp, staffName, status)
  VALUES (?, ?, 'incoming', 60, ?, 'Report Admin', 'CONNECTED'),
         (?, ?, 'incoming', 90, ?, 'Report Admin', 'CONNECTED')
`).run("CALL-BEFORE", "0901234567", beforeCutoff, "CALL-AFTER", "0901234567", afterCutoff);
db.prepare(`
  INSERT INTO monthly_payrolls (user_id, month, year, staff_code, title, branch, gross, bonus, violations, insurance, tax, net)
  VALUES (?, 3, 2020, 'RPT-1', 'Luật sư', 'HN', 30000000, 1000000, 0, 3000000, 1000000, 27000000)
`).run(userId);
db.prepare(`
  INSERT INTO hr_performances
    (id, employee_id, month, year, kpi_score, ai_score, manager_score, total_score, rank, billable_hours, non_billable_hours, court_time, client_meetings)
  VALUES ('KPI-REPORT', ?, 3, 2020, 88, 90, 92, 90, 'A', 120, 10, 8, 6)
`).run(String(userId));
db.prepare(`
  INSERT INTO hr_attendance (id, employee_id, date, check_in, working_hours, late_minutes, status)
  VALUES (?, ?, ?, ?, 8, 0, 'Present'), (?, ?, ?, ?, 9, 0, 'Present')
`).run("ATT-BEFORE", String(userId), reportDate, beforeCutoff,
  "ATT-AFTER", String(userId), reportDate, afterCutoff);

const authorizedFetch = (url: string) => fetch(`${baseUrl}${url}`, {
  headers: { Authorization: `Bearer ${token}` },
});

test("payment, call, and KPI exports apply the 17:00 Vietnam business-day cutoff", async () => {
  const [paymentResponse, callResponse, kpiResponse] = await Promise.all([
    authorizedFetch(`/payment/export?period=day&date=${reportDate}`),
    authorizedFetch(`/calls/export?period=day&date=${reportDate}`),
    authorizedFetch(`/kpi/export?period=day&date=${reportDate}`),
  ]);
  const [paymentCsv, callCsv, kpiCsv] = await Promise.all([
    paymentResponse.text(),
    callResponse.text(),
    kpiResponse.text(),
  ]);

  assert.equal(paymentResponse.status, 200);
  assert.equal(callResponse.status, 200);
  assert.equal(kpiResponse.status, 200);
  assert.match(paymentCsv, /BANK-BEFORE/);
  assert.doesNotMatch(paymentCsv, /BANK-AFTER/);
  assert.match(callCsv, /CALL-BEFORE/);
  assert.doesNotMatch(callCsv, /CALL-AFTER/);
  assert.match(callCsv, /0901234567/);
  assert.match(kpiCsv, /"8"/);
  assert.doesNotMatch(kpiCsv, /"9"/);
});

test("payroll export is period-filtered and refuses unsupported daily granularity", async () => {
  const monthResponse = await authorizedFetch("/payroll/export?period=month&date=2020-03-15");
  const monthCsv = await monthResponse.text();
  assert.equal(monthResponse.status, 200);
  assert.match(monthCsv, /RPT-1/);
  assert.match(monthCsv, /27000000/);

  const dayResponse = await authorizedFetch("/payroll/export?period=day&date=2020-03-10");
  assert.equal(dayResponse.status, 422);
  assert.match((await dayResponse.json()).error, /chỉ lưu bảng lương đã chốt theo tháng/i);

  const kpiResponse = await authorizedFetch("/kpi/export?period=month&date=2020-03-15");
  const kpiCsv = await kpiResponse.text();
  assert.equal(kpiResponse.status, 200);
  assert.match(kpiCsv, /90/);
  assert.match(kpiCsv, /Hiệu suất tháng/);
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});
