import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openSqliteDatabase } from "./sqliteDatabase";

test("a valid SQLite database opens with configured pragmas", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legalos-sqlite-open-"));
  const databasePath = path.join(directory, "data.db");

  try {
    const database = openSqliteDatabase(databasePath, ["journal_mode = WAL"]);
    try {
      assert.deepEqual(database.prepare("SELECT 1 AS ready").get(), { ready: 1 });
    } finally {
      database.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a corrupt SQLite database is preserved when opening fails", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legalos-sqlite-corrupt-"));
  const databasePath = path.join(directory, "data.db");
  const originalContents = Buffer.from("not a SQLite database");
  writeFileSync(databasePath, originalContents);

  try {
    assert.throws(() => openSqliteDatabase(databasePath, ["journal_mode = WAL"]));
    assert.deepEqual(readFileSync(databasePath), originalContents);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
