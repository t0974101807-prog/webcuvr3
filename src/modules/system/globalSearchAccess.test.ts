import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-global-search-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { canSearchPrivateLegalDocuments, filterGlobalSearchRecords }] = await Promise.all([
  import("../../db/database"),
  import("./globalSearchAccess"),
]);
(db as any).isSyncingFromFirestore = true;

const partnerId = 987654;
const accessibleRecordId = "global-search-partner-case";
const inaccessibleRecordId = "global-search-unassigned-case";
const assignedInternalRecordId = "global-search-internal-assigned-case";
const unassignedInternalRecordId = "global-search-internal-unassigned-case";
db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
  .run(accessibleRecordId, JSON.stringify({ id: accessibleRecordId, partnerUserId: String(partnerId) }));
db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
  .run(inaccessibleRecordId, JSON.stringify({ id: inaccessibleRecordId, partnerUserId: "another-partner" }));
db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
  .run(assignedInternalRecordId, JSON.stringify({ id: assignedInternalRecordId, mainAssignee: "Scoped Specialist" }));
db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
  .run(unassignedInternalRecordId, JSON.stringify({ id: unassignedInternalRecordId, mainAssignee: "Other Staff" }));

after(() => {
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("global search scopes partner ERP records to linked cases", () => {
  const records = [{ id: accessibleRecordId }, { id: inaccessibleRecordId }];
  const partner = { id: partnerId, role: "partner", account_type: "PARTNER" };

  assert.deepEqual(
    filterGlobalSearchRecords(records, partner).map(record => record.id),
    [accessibleRecordId],
  );
});

test("global search keeps the full record list for internal users", () => {
  const records = [{ id: accessibleRecordId }, { id: inaccessibleRecordId }];
  const internal = { id: 123, role: "admin", account_type: "INTERNAL" };

  assert.deepEqual(filterGlobalSearchRecords(records, internal), records);
});

test("global search applies assigned-record scope to internal users without view-all permission", () => {
  const records = [{ id: assignedInternalRecordId }, { id: unassignedInternalRecordId }];
  const specialist = {
    id: 123,
    role: "specialist",
    name: "Scoped Specialist",
    account_type: "INTERNAL",
  };

  assert.deepEqual(
    filterGlobalSearchRecords(records, specialist).map(record => record.id),
    [assignedInternalRecordId],
  );
});

test("private legal-document search requires an internal account with permission", () => {
  assert.equal(canSearchPrivateLegalDocuments(
    { role: "admin", account_type: "CUSTOMER" },
    { manageLegalDocs: 1 },
  ), false);
  assert.equal(canSearchPrivateLegalDocuments(
    { role: "admin", account_type: "PARTNER" },
    { manageLegalDocs: 1 },
  ), false);
  assert.equal(canSearchPrivateLegalDocuments(
    { role: "lawyer", account_type: "INTERNAL" },
    { manageLegalDocs: 0 },
  ), false);
  assert.equal(canSearchPrivateLegalDocuments(
    { role: "lawyer", account_type: "INTERNAL" },
    { manageLegalDocs: 1 },
  ), true);
  assert.equal(canSearchPrivateLegalDocuments(
    { role: "admin", account_type: "INTERNAL" },
    { manageLegalDocs: 0 },
  ), true);
});
