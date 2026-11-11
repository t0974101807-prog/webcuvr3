import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canExportDailyReport,
  getReportBusinessDate,
  getReportDateRange,
  getVietnamDate,
  toCsv,
} from "./reportPeriods";

test("daily reports become available after 17:00 Vietnam time", () => {
  assert.equal(canExportDailyReport("2026-11-11", new Date("2026-11-11T09:59:00.000Z")), false);
  assert.equal(canExportDailyReport("2026-11-11", new Date("2026-11-11T10:00:00.000Z")), true);
  assert.equal(canExportDailyReport("2026-11-10", new Date("2026-11-11T03:00:00.000Z")), true);
  assert.equal(canExportDailyReport("2026-11-12", new Date("2026-11-11T12:00:00.000Z")), false);
});

test("actions at or after 17:00 are attributed to the next Vietnam calendar date", () => {
  assert.equal(getReportBusinessDate("2026-11-11T09:59:59.000Z"), "2026-11-11");
  assert.equal(getReportBusinessDate("2026-11-11T10:00:00.000Z"), "2026-11-12");
  assert.equal(getReportBusinessDate("invalid"), null);
});

test("period ranges use Monday weeks and valid calendar boundaries", () => {
  assert.deepEqual(getReportDateRange("week", "2026-11-11"), {
    startDate: "2026-11-09",
    endDate: "2026-11-15",
  });
  assert.deepEqual(getReportDateRange("month", "2026-02-11"), {
    startDate: "2026-02-01",
    endDate: "2026-02-28",
  });
  assert.deepEqual(getReportDateRange("year", "2026-11-11"), {
    startDate: "2026-01-01",
    endDate: "2026-12-31",
  });
  assert.equal(getReportDateRange("day", "2026-02-30"), null);
});

test("date helpers and CSV escaping are deterministic and formula-safe", () => {
  assert.equal(getVietnamDate(new Date("2026-11-11T10:00:00.000Z")), "2026-11-11");
  assert.equal(toCsv([{ name: '=HYPERLINK("x")', amount: 1 }]), '"name","amount"\r\n"\'=HYPERLINK(""x"")","1"');
});
