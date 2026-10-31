import assert from "node:assert/strict";
import Database from "better-sqlite3";
import test from "node:test";
import { verifyDatabaseReadiness } from "./databaseReadiness";

test("database readiness succeeds when SQLite accepts a query", () => {
  const database = new Database(":memory:");

  try {
    assert.doesNotThrow(() => verifyDatabaseReadiness(database));
  } finally {
    database.close();
  }
});

test("database readiness fails when the SQLite connection is closed", () => {
  const database = new Database(":memory:");
  database.close();

  assert.throws(() => verifyDatabaseReadiness(database));
});
