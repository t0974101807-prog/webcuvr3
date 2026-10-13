import assert from "node:assert/strict";
import test from "node:test";
import { deduplicateDashboardStatsRecords, filterDashboardStatsRecords } from "./dashboardStats";

test("excludes flagged records from dashboard counts without dropping unflagged records", () => {
  const activeRecord = { id: "active-1", excludeFromDashboardStats: false };
  const legacyRecord = { id: "legacy-1" };
  const excludedRecord = { id: "stale-1", excludeFromDashboardStats: true };

  assert.deepEqual(
    filterDashboardStatsRecords([activeRecord, legacyRecord, excludedRecord]),
    [activeRecord, legacyRecord],
  );
});

test("counts one dashboard record per stable system identity", () => {
  const primaryCopy = { id: "HS-001", systemId: "SYS-001" };
  const duplicateCopy = { id: "legacy-001", systemId: "SYS-001" };
  const independentRecord = { id: "HS-002" };

  assert.deepEqual(
    deduplicateDashboardStatsRecords([primaryCopy, duplicateCopy, independentRecord]),
    [primaryCopy, independentRecord],
  );
});
