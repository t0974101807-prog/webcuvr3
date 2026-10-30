import assert from "node:assert/strict";
import test from "node:test";
import { countRecentTimestampedEvents, deduplicateDashboardStatsRecords, filterDashboardStatsRecords, getDashboardStatsRecords, isNewDeviceLoginAudit, isOnLocalDay, summarizeDashboardRecords } from "./dashboardStats";

test("matches audit timestamps to the local day and ignores time-only values", () => {
  const referenceDate = new Date(2025, 5, 15, 12);
  const sameDayTimestamp = new Date(2025, 5, 15, 8).toISOString();
  const previousDayTimestamp = new Date(2025, 5, 14, 23).toISOString();

  assert.equal(isOnLocalDay(sameDayTimestamp, referenceDate), true);
  assert.equal(isOnLocalDay(previousDayTimestamp, referenceDate), false);
  assert.equal(isOnLocalDay("08:15:30", referenceDate), false);
});

test("counts only explicit new-device audit metadata", () => {
  assert.equal(isNewDeviceLoginAudit('{"isNewDevice":true}'), true);
  assert.equal(isNewDeviceLoginAudit('{"isNewDevice":false}'), false);
  assert.equal(isNewDeviceLoginAudit('{"isNewDevice":"true"}'), false);
  assert.equal(isNewDeviceLoginAudit("invalid-json"), false);
});

test("counts timestamped security events within the requested window only", () => {
  const now = Date.parse("2026-10-29T12:00:00.000Z");
  const events = [
    { timestamp: "2026-10-29T11:00:00.000Z" },
    { timestamp: "2026-10-28T12:00:00.000Z" },
    { timestamp: "2026-10-28T11:59:59.999Z" },
    { timestamp: "2026-10-29T12:00:01.000Z" },
    { timestamp: "not-a-date" },
  ];

  assert.equal(countRecentTimestampedEvents(events, now, 24 * 60 * 60 * 1000), 2);
});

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

test("builds system-wide dashboard counts from unique active records only", () => {
  const primaryCopy = { id: "case-1", systemId: "SYS-001" };
  const duplicateCopy = { id: "legacy-1", systemId: "SYS-001" };
  const deletedRecord = { id: "case-2", deleted: 1 };
  const deletedLegacyRecord = { id: "case-3", is_deleted: 1 };
  const trashedRecord = { id: "case-4", status: "TRASHED" };
  const hiddenRecord = { id: "case-5", excludeFromDashboardStats: true };
  const unidentifiedRecord = { title: "Missing identifier" };

  assert.deepEqual(
    getDashboardStatsRecords([
      primaryCopy,
      duplicateCopy,
      deletedRecord,
      deletedLegacyRecord,
      trashedRecord,
      hiddenRecord,
      unidentifiedRecord,
    ]),
    [primaryCopy],
  );
});

test("summarizes all active system records without exposing record details", () => {
  const summary = summarizeDashboardRecords([
    { id: "case-1", systemId: "SYS-001", status: "Đang xử lý", category: "Tranh tụng", feeAmount: "1.500.000", mainAssignee: "Luật sư A", created_at: "2025-06-10" },
    { id: "legacy-1", systemId: "SYS-001", status: "Đang xử lý", category: "Tranh tụng", feeAmount: "1.500.000" },
    { id: "case-2", status: "Hoàn thành", practice_area: "Tư vấn", revenue: 250000, created_at: "2025-06-12" },
    { id: "case-3", status: "Quá hạn", practice_area: "Đại diện", is_deleted: 1 },
  ], new Date(2025, 5, 15, 12));

  assert.equal(summary.total, 2);
  assert.equal(summary.activeCases, 1);
  assert.equal(summary.completedCases, 1);
  assert.equal(summary.overdueCases, 0);
  assert.equal(summary.totalRevenue, 1_750_000);
  assert.equal(summary.assignedRecords, 1);
  assert.equal(summary.unassignedRecords, 1);
  assert.deepEqual(summary.monthlyTrend[5], { year: 2025, month: 6, records: 2, revenue: 1.75 });
  assert.deepEqual(summary.domainBreakdown.map(({ key, total }) => [key, total]), [
    ["litigation", 1], ["consultation", 1], ["representation", 0], ["compliance", 0], ["arbitration", 0],
  ]);
  assert.equal("records" in summary, false);
});
