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
  const databaseManagerUrl = pathToFileURL(path.resolve("src/db/DatabaseManager.ts")).href;
  const checkMigration = `
    const { default: db } = await import(${JSON.stringify(moduleUrl)});
    const { DatabaseManager, getLitigationDb, getConsultationDb, getRepresentationDb, getComplianceDb, getArbitrationDb } =
      await import(${JSON.stringify(databaseManagerUrl)});
    const domainDatabases = [
      getLitigationDb(),
      getConsultationDb(),
      getRepresentationDb(),
      getComplianceDb(),
      getArbitrationDb(),
    ];
    for (const domainDb of domainDatabases) {
      const indexes = domainDb.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all();
      if (!indexes.some(({ name }) => name.startsWith("idx_multisite_identity_"))) {
        throw new Error("A domain case database is missing its identity index.");
      }
    }
    db.close();
    DatabaseManager.closeAll();
  `;

  try {
    try {
      execFileSync(
        process.execPath,
        ["--import", "tsx", "--input-type=module", "-e", checkMigration],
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
