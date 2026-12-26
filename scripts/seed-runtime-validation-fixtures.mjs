import Database from "better-sqlite3";
import { realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const databasePath = process.env.SQLITE_DB_PATH;
if (process.env.RUNTIME_VALIDATION_FIXTURES !== "1" || !databasePath) {
  throw new Error("Set RUNTIME_VALIDATION_FIXTURES=1 and SQLITE_DB_PATH for an isolated runtime-validation database.");
}

const resolvedDatabasePath = realpathSync(databasePath);
const temporaryRoot = realpathSync(os.tmpdir());
const dataDirectory = path.dirname(resolvedDatabasePath);
if (
  !resolvedDatabasePath.startsWith(`${temporaryRoot}${path.sep}`)
  || !path.basename(dataDirectory).startsWith("lawfirm-runtime-validation-")
) {
  throw new Error("Refusing to seed fixtures outside a lawfirm-runtime-validation-* temporary database.");
}

const db = new Database(resolvedDatabasePath);
try {
  const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
  if (!admin) throw new Error("The isolated runtime database must contain its seeded admin account.");
  db.prepare("UPDATE users SET known_devices = ? WHERE id = ?")
    .run(JSON.stringify(["runtime-validation-synthetic-device"]), admin.id);

  const transaction = db.transaction(() => {
    const insertPayment = db.prepare(`
      INSERT OR REPLACE INTO payment_transactions
        (id, amount, transaction_time, transaction_id, status, created_at, transfer_content, reconciliation_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPayment.run(
      "RT-SYN-BEFORE",
      100,
      "2020-03-10T09:30:00.000Z",
      "TEST-RT-BEFORE",
      "Matched",
      "2020-03-10T09:30:00.000Z",
      "Synthetic runtime fixture before cutoff",
      "Synthetic test fixture",
    );
    insertPayment.run(
      "RT-SYN-AFTER",
      200,
      "2020-03-10T10:30:00.000Z",
      "TEST-RT-AFTER",
      "Matched",
      "2020-03-10T10:30:00.000Z",
      "Synthetic runtime fixture after cutoff",
      "Synthetic test fixture",
    );
    insertPayment.run(
      "RT-SYN-PENDING",
      300,
      "2020-03-10T09:00:00.000Z",
      "TEST-RT-PENDING",
      "Pending",
      "2020-03-10T09:00:00.000Z",
      "Synthetic pending runtime fixture",
      "Synthetic test fixture",
    );

    db.prepare(`
      INSERT OR REPLACE INTO voip_calls
        (id, phone, type, duration, timestamp, staffName, status)
      VALUES (?, ?, 'incoming', ?, ?, 'Runtime Validation Admin', 'CONNECTED')
    `).run("RT-SYN-CALL", "0901234567", 60, "2020-03-10T09:30:00.000Z");

    db.prepare(`
      INSERT OR REPLACE INTO monthly_payrolls
        (user_id, month, year, staff_code, title, branch, gross, bonus, violations, insurance, tax, net)
      VALUES (?, 3, 2020, 'RT-SYN-ADMIN', 'Luật sư', 'HN', 30000000, 1000000, 0, 3000000, 1000000, 27000000)
    `).run(admin.id);

    db.prepare(`
      INSERT OR REPLACE INTO hr_performances
        (id, employee_id, month, year, kpi_score, ai_score, manager_score, total_score, rank, billable_hours, non_billable_hours, court_time, client_meetings)
      VALUES ('RT-SYN-KPI', ?, 3, 2020, 88, 90, 92, 90, 'A', 120, 10, 8, 6)
    `).run(String(admin.id));

    db.prepare(`
      INSERT OR REPLACE INTO hr_attendance
        (id, employee_id, date, check_in, working_hours, late_minutes, status)
      VALUES (?, ?, '2020-03-10', '2020-03-10T09:30:00.000Z', 8, 0, 'Present')
    `).run("RT-SYN-ATTENDANCE", String(admin.id));
  });

  transaction();
  console.log("Seeded isolated runtime fixtures: payment, call, payroll, KPI, and attendance.");
} finally {
  db.close();
}
