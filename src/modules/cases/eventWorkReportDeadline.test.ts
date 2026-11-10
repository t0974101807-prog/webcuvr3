import assert from "node:assert/strict";
import test from "node:test";
import {
  getEventWorkReportAvailableAt,
  getEventWorkReportDueAt,
  isEventWorkReportLate,
} from "./eventWorkReportDeadline";

test("morning report is due at 17:00 on the scheduled day in Vietnam", () => {
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-03", startTime: "09:00" }),
    "2026-11-03T10:00:00.000Z",
  );
});

test("afternoon report is due at 07:00 the following day", () => {
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-03", startTime: "14:00" }),
    "2026-11-04T00:00:00.000Z",
  );
});

test("Friday afternoon and weekend reports are due Monday at 07:00", () => {
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-06", startTime: "14:00" }),
    "2026-11-09T00:00:00.000Z",
  );
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-07", startTime: "10:00" }),
    "2026-11-09T00:00:00.000Z",
  );
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-08", startTime: "15:00" }),
    "2026-11-09T00:00:00.000Z",
  );
});

test("Friday morning remains due Friday at 17:00", () => {
  assert.equal(
    getEventWorkReportDueAt({ startDate: "2026-11-06", startTime: "09:00" }),
    "2026-11-06T10:00:00.000Z",
  );
});

test("invalid event dates and times do not produce an open-ended deadline", () => {
  assert.equal(getEventWorkReportDueAt({ startDate: "2026-02-30", startTime: "09:00" }), null);
  assert.equal(getEventWorkReportDueAt({ startDate: "2026-11-03", startTime: "25:00" }), null);
});

test("the report is late at the deadline, not after it", () => {
  const deadline = "2026-11-03T10:00:00.000Z";
  assert.equal(isEventWorkReportLate(deadline, new Date("2026-11-03T09:59:59.999Z")), false);
  assert.equal(isEventWorkReportLate(deadline, new Date(deadline)), true);
});

test("the report is not available before its scheduled start", () => {
  assert.equal(
    getEventWorkReportAvailableAt({ startDate: "2026-11-03", startTime: "14:30" }),
    "2026-11-03T07:30:00.000Z",
  );
  assert.equal(
    getEventWorkReportAvailableAt({ startDate: "2026-11-03", allDay: true }),
    "2026-11-02T17:00:00.000Z",
  );
});
