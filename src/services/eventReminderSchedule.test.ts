import assert from "node:assert/strict";
import { test } from "node:test";
import { getReminderOffsetMs, isReminderDue } from "./eventReminderSchedule";

test("parses supported Vietnamese and legacy reminder values", () => {
  assert.equal(getReminderOffsetMs("15 phút trước"), 15 * 60 * 1000);
  assert.equal(getReminderOffsetMs("15_min"), 15 * 60 * 1000);
  assert.equal(getReminderOffsetMs("1hour"), 60 * 60 * 1000);
  assert.equal(getReminderOffsetMs("1 ngày trước"), 24 * 60 * 60 * 1000);
  assert.equal(getReminderOffsetMs("none"), null);
});

test("fires only after the reminder threshold and before the event", () => {
  const eventAt = Date.parse("2026-10-02T15:00:00.000Z");
  assert.equal(isReminderDue(eventAt, "15_min", eventAt - 16 * 60 * 1000), false);
  assert.equal(isReminderDue(eventAt, "15_min", eventAt - 15 * 60 * 1000), true);
  assert.equal(isReminderDue(eventAt, "15_min", eventAt - 1), true);
  assert.equal(isReminderDue(eventAt, "15_min", eventAt), false);
});