import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-firestore-record-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";

const [{ SystemDataAccess }, { applyFirestoreRecordChange }] = await Promise.all([
  import("../system/data-access/SystemDataAccess"),
  import("./recordFirestoreSync"),
]);

test("initial cloud snapshot backfills missing records but does not overwrite ambiguous local state", () => {
  SystemDataAccess.saveRecord({
    id: "record-existing",
    title: "Local domain value",
    category: "tranh_tung",
    practice_area: "tranh_tung",
  } as any);

  const ambiguousUpdateApplied = applyFirestoreRecordChange("added", "record-existing", {
    data: JSON.stringify({ id: "record-existing", title: "Cloud value without timestamp", practice_area: "tranh_tung" }),
  }, true);
  assert.equal(ambiguousUpdateApplied, false);
  assert.equal(SystemDataAccess.getRecordById("record-existing")?.title, "Local domain value");

  const backfillApplied = applyFirestoreRecordChange("added", "record-missing", {
    data: JSON.stringify({ id: "record-missing", title: "Cloud backfill", practice_area: "tu_van" }),
  }, true);
  assert.equal(backfillApplied, true);
  assert.equal(SystemDataAccess.getRecordById("record-missing")?.title, "Cloud backfill");
});

test("initial cloud snapshot applies newer timestamps and runtime changes update or remove domain records", () => {
  SystemDataAccess.saveRecord({
    id: "record-versioned",
    title: "Local newer value",
    practice_area: "tranh_tung",
    updated_at: "2026-09-30T12:00:00.000Z",
  } as any);

  assert.equal(applyFirestoreRecordChange("added", "record-versioned", {
    data: { id: "record-versioned", title: "Cloud older value", practice_area: "tranh_tung", updated_at: "2026-09-29T12:00:00.000Z" },
  }, true), false);
  assert.equal(applyFirestoreRecordChange("added", "record-versioned", {
    data: { id: "record-versioned", title: "Cloud newer value", practice_area: "tranh_tung", updated_at: "2026-10-01T12:00:00.000Z" },
  }, true), true);
  assert.equal(SystemDataAccess.getRecordById("record-versioned")?.title, "Cloud newer value");

  assert.equal(applyFirestoreRecordChange("modified", "record-versioned", {
    data: JSON.stringify({ id: "record-versioned", title: "Live cloud change", practice_area: "tranh_tung" }),
  }), true);
  assert.equal(SystemDataAccess.getRecordById("record-versioned")?.title, "Live cloud change");

  assert.equal(applyFirestoreRecordChange("removed", "record-versioned"), true);
  assert.equal(SystemDataAccess.getRecordById("record-versioned"), null);
});