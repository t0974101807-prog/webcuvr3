import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { test } from "node:test";

test("SQLite online backup restores committed records into a clean database path", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legalos-sqlite-restore-"));
  const sourcePath = path.join(directory, "source.db");
  const backupPath = path.join(directory, "backup.db");
  const restoredPath = path.join(directory, "restored", "lawfirm.db");

  try {
    const source = new Database(sourcePath);
    try {
      source.pragma("journal_mode = WAL");
      source.exec("CREATE TABLE recovery_probe (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
      source.prepare("INSERT INTO recovery_probe (id, value) VALUES (?, ?)").run(1, "committed-before-backup");
      await source.backup(backupPath);
    } finally {
      source.close();
    }

    const backup = new Database(backupPath, { readonly: true, fileMustExist: true });
    try {
      assert.equal(backup.pragma("integrity_check", { simple: true }), "ok");
      assert.deepEqual(
        backup.prepare("SELECT id, value FROM recovery_probe ORDER BY id").all(),
        [{ id: 1, value: "committed-before-backup" }],
      );
    } finally {
      backup.close();
    }

    mkdirSync(path.dirname(restoredPath));
    copyFileSync(backupPath, restoredPath);

    const restored = new Database(restoredPath, { readonly: true, fileMustExist: true });
    try {
      assert.equal(restored.pragma("integrity_check", { simple: true }), "ok");
      assert.deepEqual(
        restored.prepare("SELECT id, value FROM recovery_probe ORDER BY id").all(),
        [{ id: 1, value: "committed-before-backup" }],
      );
    } finally {
      restored.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
