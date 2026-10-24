import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-migration-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";

const [{ default: db }, { SystemDataAccess }, { runMigration }] = await Promise.all([
  import("./database"),
  import("../system/data-access/SystemDataAccess"),
  import("./migration"),
]);

test("legacy startup migration preserves existing domain records and backfills missing IDs", () => {
  const existingId = `migration-current-${Date.now()}`;
  const missingId = `migration-missing-${Date.now()}`;

  SystemDataAccess.saveRecord({
    id: existingId,
    title: "Newer domain value",
    category: "tranh_tung",
    practice_area: "tranh_tung",
    status: "Đang xử lý",
    updated_at: "2026-09-30T12:00:00.000Z",
  } as any);

  db.prepare("INSERT OR REPLACE INTO erp_records (id, data) VALUES (?, ?)").run(
    existingId,
    JSON.stringify({
      id: existingId,
      title: "Stale legacy value",
      category: "tranh_tung",
      practice_area: "tranh_tung",
      status: "Tiếp nhận",
      updated_at: "2026-09-29T12:00:00.000Z",
    }),
  );
  db.prepare("INSERT OR REPLACE INTO erp_records (id, data) VALUES (?, ?)").run(
    missingId,
    JSON.stringify({
      id: missingId,
      title: "Legacy-only value",
      category: "tranh_tung",
      practice_area: "tranh_tung",
      status: "Tiếp nhận",
    }),
  );

  runMigration();

  assert.equal(SystemDataAccess.getRecordById(existingId)?.title, "Newer domain value");
  assert.equal(SystemDataAccess.getRecordById(missingId)?.title, "Legacy-only value");
});
