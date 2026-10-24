import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const persistentDir = mkdtempSync(path.join(os.tmpdir(), "lawfirm-sqlite-path-test-"));
process.env.NODE_ENV = "production";
process.env.SQLITE_DATA_DIR = persistentDir;

const { DatabaseManager } = await import("./DatabaseManager");

test("places domain databases in the configured persistent SQLite directory", () => {
  assert.equal(DatabaseManager.getDbPath("litigation"), path.join(persistentDir, "litigation.db"));
  assert.equal(DatabaseManager.getDbPath("consultation"), path.join(persistentDir, "consultation.db"));
});

test("preserves database files when SQLite cannot open them", () => {
  const dbPath = DatabaseManager.getDbPath("compliance");
  const originalBytes = Buffer.from("preserve-this-database-file");
  writeFileSync(dbPath, originalBytes);

  assert.throws(() => DatabaseManager.getConnection("compliance"));
  assert.equal(existsSync(dbPath), true);
  assert.deepEqual(readFileSync(dbPath), originalBytes);
});
