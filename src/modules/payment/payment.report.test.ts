import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const tempRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-finance-report-test-"));
process.chdir(tempRoot);
process.env.NODE_ENV = "test";

const [{ default: db }, { financialReportEngine }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./payment.report"),
  import("../../system/data-access/SystemDataAccess")
]);

test("financial summary is read-only and excludes simulated or inferred receipts", () => {
  const caseId = "report-test-case";
  const now = new Date();
  const dueDate = new Date(now.getFullYear(), now.getMonth(), 15).toISOString().slice(0, 10);
  const timestamp = now.toISOString();

  db.prepare(`INSERT INTO payments (id, case_id, case_code, client_name, contract_value, paid_amount, remaining_amount, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run("PAY-REPORT-TEST", caseId, "CASE-REPORT-TEST", "Fixture Client", 1000000, 900000, 100000, "Partially Paid", timestamp, timestamp);
  SystemDataAccess.saveRecord({
    id: caseId,
    systemId: "1234567890",
    code: "HS-2026-001",
    title: "Fixture case",
    category: "Hình sự",
    feeAmount: 1000000
  } as any);
  db.prepare(`INSERT INTO payment_schedules (id, payment_id, case_id, case_code, payment_ref, round, amount, due_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run("SCHED-REPORT-REAL", "PAY-REPORT-TEST", caseId, "CASE-REPORT-TEST", "REF-REAL", 1, 300000, dueDate, "Completed",
      "SCHED-REPORT-PENDING", "PAY-REPORT-TEST", caseId, "CASE-REPORT-TEST", "REF-PENDING", 2, 700000, dueDate, "Pending");

  const insertTransaction = db.prepare(`INSERT INTO payment_transactions
    (id, payment_ref, schedule_id, case_id, amount, transfer_content, transaction_time, transaction_id, status, reconciliation_notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertTransaction.run("TX-REPORT-REAL", "REF-REAL", "SCHED-REPORT-REAL", caseId, 125000, "REF-REAL", timestamp, "BANK-REAL-123", "Matched", "Bank webhook reconciliation", timestamp);
  insertTransaction.run("TX-REPORT-SIM", "REF-REAL", "SCHED-REPORT-REAL", caseId, 250000, "REF-REAL", timestamp, "SIM-123", "Matched", "Simulation", timestamp);
  insertTransaction.run("TX-REPORT-INFERRED", "REF-PENDING", "SCHED-REPORT-PENDING", caseId, 525000, "CHUYEN KHOAN THANH TOAN DOT 2", timestamp, "FT-INFERRED", "Matched", "Tự động đối chiếu thành công qua Banking Gateway", timestamp);

  const insertReceipt = db.prepare(`INSERT INTO receipts
    (id, receipt_code, payment_ref, case_id, case_code, client_name, amount, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertReceipt.run("REC-REPORT-REAL", "PT-REAL", "REF-REAL", caseId, "CASE-REPORT-TEST", "Fixture Client", 125000, "Webhook matched", timestamp);
  insertReceipt.run("REC-REPORT-INFERRED", "PT-INFERRED", "REF-PENDING", caseId, "CASE-REPORT-TEST", "Fixture Client", 525000, "Phiếu thu tự động đợt 2 hợp đồng CASE-REPORT-TEST", timestamp);

  const before = {
    payments: (db.prepare("SELECT COUNT(*) AS count FROM payments").get() as any).count,
    schedules: (db.prepare("SELECT COUNT(*) AS count FROM payment_schedules").get() as any).count,
    transactions: (db.prepare("SELECT COUNT(*) AS count FROM payment_transactions").get() as any).count,
    receipts: (db.prepare("SELECT COUNT(*) AS count FROM receipts").get() as any).count
  };

  const report = financialReportEngine.getSummaryReport();

  assert.equal(report.totalContractValue, 1000000);
  assert.equal(report.totalCollected, 125000);
  assert.equal(report.totalPending, 875000);
  assert.equal(report.receiptsCount, 1);
  assert.equal(report.completedSchedulesCount, 1);
  assert.equal(report.monthlyRevenue.at(-1)?.collected, 125000);
  assert.equal(report.monthlyRevenue.at(-1)?.expected, 1000000);
  assert.equal(report.topDebtCases.find(item => item.caseId === caseId)?.caseCode, "HS-2026-001");
  assert.deepEqual({
    payments: (db.prepare("SELECT COUNT(*) AS count FROM payments").get() as any).count,
    schedules: (db.prepare("SELECT COUNT(*) AS count FROM payment_schedules").get() as any).count,
    transactions: (db.prepare("SELECT COUNT(*) AS count FROM payment_transactions").get() as any).count,
    receipts: (db.prepare("SELECT COUNT(*) AS count FROM receipts").get() as any).count
  }, before, "dashboard read must not create payment plans, transactions, or receipts");
});