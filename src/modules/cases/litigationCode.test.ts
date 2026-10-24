import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import {
  extractStoredCaseCodes,
  getNextLitigationSequence,
  persistCaseCodeIfColumnExists,
  withLitigationCodeAllocation
} from "./litigationCode";

test("ignores codes from other years when generating the next sequence", () => {
  assert.equal(getNextLitigationSequence(["HS-2025-029", "DS-2026-004"], 2026), 5);
});

test("extracts saved case codes and only accepts valid legacy IDs as case codes", () => {
  const codes = extractStoredCaseCodes([
    JSON.stringify({ id: "system-1", systemId: "system-1", code: "HS-2026-003" }),
    JSON.stringify({ id: "HS-2026-004", systemId: "system-2" }),
    JSON.stringify({ id: "system-3", caseCode: "DS-2026-005" }),
    JSON.stringify({ id: "system-4", code: "HNGĐ-2026-006" })
  ], ["TA-2026-006"]);

  assert.deepEqual(codes, ["HS-2026-003", "HS-2026-004", "DS-2026-005", "HNGĐ-2026-006", "TA-2026-006"]);
});

test("fails explicitly when a stored case record cannot be parsed", () => {
  assert.throws(() => extractStoredCaseCodes(["not-json"]), SyntaxError);
});

test("does not alter the cases schema when the optional code column is absent", (t) => {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE cases (id TEXT PRIMARY KEY, name TEXT)");
  db.prepare("INSERT INTO cases (id, name) VALUES (?, ?)").run("system-1", "Case");

  assert.equal(persistCaseCodeIfColumnExists(db, "system-1", "HS-2026-001"), false);
  assert.deepEqual(
    (db.prepare("PRAGMA table_info(cases)").all() as Array<{ name: string }>).map((column) => column.name),
    ["id", "name"]
  );
});

test("persists the code without changing the system record key when the column exists", (t) => {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE cases (id TEXT PRIMARY KEY, name TEXT, code TEXT)");
  db.prepare("INSERT INTO cases (id, name) VALUES (?, ?)").run("system-1", "Case");

  assert.equal(persistCaseCodeIfColumnExists(db, "system-1", "HS-2026-001"), true);
  assert.deepEqual(db.prepare("SELECT id, code FROM cases").get(), {
    id: "system-1",
    code: "HS-2026-001"
  });
});

test("stores a code reservation when the case row has not been created yet", (t) => {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE cases (id TEXT PRIMARY KEY, code TEXT)");

  assert.equal(persistCaseCodeIfColumnExists(db, "system-2", "DS-2026-002"), true);
  assert.deepEqual(db.prepare("SELECT id, code FROM cases").get(), {
    id: "system-2",
    code: "DS-2026-002"
  });
});

test("allocates and persists each new code within a serialized database transaction", (t) => {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE cases (code TEXT)");

  const allocate = () => withLitigationCodeAllocation(
    db,
    () => {
      const codes = (db.prepare("SELECT code FROM cases").all() as Array<{ code: string }>).map((row) => row.code);
      return `HS-2026-${String(getNextLitigationSequence(codes, 2026)).padStart(3, "0")}`;
    },
    (code) => db.prepare("INSERT INTO cases (code) VALUES (?)").run(code).changes
  );

  assert.deepEqual(allocate(), { code: "HS-2026-001", result: 1 });
  assert.deepEqual(allocate(), { code: "HS-2026-002", result: 1 });
});

test("rolls back a code allocation when persistence fails", (t) => {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE cases (code TEXT)");

  assert.throws(() => withLitigationCodeAllocation(
    db,
    () => "HS-2026-001",
    () => {
      db.prepare("INSERT INTO cases (code) VALUES (?)").run("HS-2026-001");
      throw new Error("persist failed");
    }
  ), /persist failed/);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM cases").get() as { count: number }).count, 0);
});