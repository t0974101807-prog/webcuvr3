import assert from "node:assert/strict";
import Database from "better-sqlite3";
import test from "node:test";
import { ensureUniqueRecordIdentities } from "./sqliteSyncIdentity";

test("identity migration creates a unique index for valid single and composite keys", () => {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE clients (id TEXT, name TEXT);
    INSERT INTO clients VALUES ('client-1', 'A');
    INSERT INTO clients VALUES ('client-2', 'B');
    CREATE TABLE splits (case_id TEXT, employee_id TEXT, percent INTEGER);
    INSERT INTO splits VALUES ('case-1', 'staff-1', 50);
    INSERT INTO splits VALUES ('case-1', 'staff-2', 50);
  `);

  try {
    ensureUniqueRecordIdentities(database, {
      clients: ["id"],
      splits: ["case_id", "employee_id"],
      optional_table: ["id"],
    });

    assert.throws(
      () => database.prepare("INSERT INTO clients VALUES ('client-1', 'duplicate')").run(),
      /UNIQUE constraint failed/
    );
    assert.throws(
      () => database.prepare("INSERT INTO splits VALUES ('case-1', 'staff-1', 10)").run(),
      /UNIQUE constraint failed/
    );
  } finally {
    database.close();
  }
});

test("identity migration rejects duplicate rows without deleting or rewriting them", () => {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE clients (id TEXT, name TEXT);
    INSERT INTO clients VALUES ('duplicate', 'A');
    INSERT INTO clients VALUES ('duplicate', 'B');
  `);

  try {
    assert.throws(
      () => ensureUniqueRecordIdentities(database, { clients: ["id"] }),
      /contains duplicate sync identities/
    );
    assert.deepEqual(database.prepare("SELECT COUNT(*) AS count FROM clients").get(), { count: 2 });
    const index = database.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_multisite_identity_clients'"
    ).get();
    assert.equal(index, undefined);
  } finally {
    database.close();
  }
});

test("identity migration rejects missing identities or undefined key columns", () => {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE clients (id TEXT, name TEXT);
    INSERT INTO clients VALUES (NULL, 'missing');
  `);

  try {
    assert.throws(
      () => ensureUniqueRecordIdentities(database, { clients: ["id"] }),
      /contains rows with an empty sync identity/
    );
    assert.throws(
      () => ensureUniqueRecordIdentities(database, { clients: ["unknown_id"] }),
      /is missing sync identity column/
    );
  } finally {
    database.close();
  }
});
