import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-database-seed-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");

const fixtureDb = new Database(process.env.SQLITE_DB_PATH);
fixtureDb.exec(`
  CREATE TABLE finance_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, amount INTEGER, category TEXT,
    description TEXT, date TEXT, created_by TEXT, status TEXT DEFAULT 'completed', approved_by TEXT
  );
  CREATE TABLE company_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, value INTEGER, purchase_date TEXT, description TEXT
  );
  CREATE TABLE company_debts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, debtor_name TEXT, type TEXT, amount INTEGER,
    due_date TEXT, status TEXT, description TEXT
  );
  CREATE TABLE tax_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT, period TEXT, year INTEGER, tax_type TEXT,
    amount INTEGER, status TEXT, submission_date TEXT, notes TEXT
  );
  CREATE TABLE budget_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT, period TEXT, year INTEGER, budget_amount INTEGER,
    expected_revenue INTEGER, expected_expense INTEGER, notes TEXT
  );
  CREATE TABLE salary_payment_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, month INTEGER, year INTEGER, total_amount INTEGER,
    status TEXT DEFAULT 'pending_approval', created_by TEXT, approved_by TEXT, paid_at TEXT, details TEXT
  );
  CREATE TABLE appointments (
    id TEXT PRIMARY KEY, client_name TEXT NOT NULL, phone TEXT, category TEXT, date_time TEXT,
    assigned_staff TEXT, type TEXT, notes TEXT, status TEXT DEFAULT 'pending', created_at TEXT
  );
`);
fixtureDb.exec(`
  INSERT INTO finance_transactions (type, amount, category, description, date)
    VALUES ('thu', 1, 'test', 'preserve-on-startup', '2026-01-01');
  INSERT INTO company_assets (name, value, purchase_date)
    VALUES ('preserve-on-startup', 1, '2026-01-01');
  INSERT INTO company_debts (debtor_name, type, amount, status)
    VALUES ('preserve-on-startup', 'test', 1, 'pending');
  INSERT INTO tax_reports (period, year, tax_type, amount, status)
    VALUES ('test', 2026, 'test', 1, 'pending');
  INSERT INTO budget_plans (period, year, budget_amount, expected_revenue, expected_expense)
    VALUES ('test', 2026, 1, 1, 1);
  INSERT INTO salary_payment_orders (month, year, total_amount, details)
    VALUES (1, 2026, 1, 'preserve-on-startup');
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes)
    VALUES ('legacy-appointment', 'Legacy Client', '0900000000', 'test', '2026-10-10', 'consultation', 'preserve-on-startup');
`);
fixtureDb.close();

const { default: db } = await import("./database");

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("startup preserves existing financial records", () => {
  const financeTables = [
    "finance_transactions",
    "company_assets",
    "company_debts",
    "tax_reports",
    "budget_plans",
    "salary_payment_orders",
  ];
  for (const table of financeTables) {
    const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
    assert.equal(row.count, 1, `Expected startup to preserve the existing ${table} row`);
  }
});

test("does not seed reusable external account credentials into a new database", () => {
  const row = db.prepare("SELECT COUNT(*) AS count FROM gmail_accounts").get() as { count: number };
  assert.equal(row.count, 0);
});

test("upgrades legacy appointments with client ownership without losing existing rows", () => {
  const columns = db.pragma("table_info(appointments)") as Array<{ name: string }>;
  assert.ok(columns.some(column => column.name === "client_user_id"));

  const appointment = db.prepare("SELECT notes FROM appointments WHERE id = ?").get("legacy-appointment") as {
    notes: string;
  };
  assert.equal(appointment.notes, "preserve-on-startup");

  const index = db.prepare("PRAGMA index_list(appointments)").all() as Array<{ name: string }>;
  assert.ok(index.some(entry => entry.name === "idx_appointments_client_user_id"));
});
