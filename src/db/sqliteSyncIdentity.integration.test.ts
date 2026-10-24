import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

test("opt-in identity migration validates the complete local sync schema", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legalos-sync-schema-"));
  const databasePath = path.join(directory, "lawfirm.db");
  const moduleUrl = pathToFileURL(path.resolve("src/db/database.ts")).href;

  try {
    try {
      execFileSync(
        process.execPath,
        ["--import", "tsx", "--input-type=module", "-e", `await import(${JSON.stringify(moduleUrl)})`],
        {
          env: {
            ...process.env,
            NODE_ENV: "test",
            SQLITE_DATA_DIR: directory,
            SQLITE_DB_PATH: databasePath,
            MULTISITE_SYNC_IDENTITY_MIGRATION: "true",
          },
          stdio: "pipe",
          timeout: 30_000,
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      assert.fail(`Identity migration failed against the bootstrap schema: ${message}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
