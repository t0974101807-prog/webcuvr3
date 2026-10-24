import test from "node:test";
import assert from "node:assert/strict";
import { buildMonthlyAttendanceRows } from "./hrAttendance";

test("builds a timesheet for the selected month and excludes logs from other months", () => {
  const result = buildMonthlyAttendanceRows(
    [{ id: 7, staff_code: "NV-7", name: "Nguyễn An" }],
    [
      { employee_id: 7, date: "2026-02-02", late_minutes: 5 },
      { employee_id: 7, date: "2026-02-02", late_minutes: 0 },
      { employee_id: 7, date: "2026-01-03", late_minutes: 10 },
      { employee_id: 7, date: "2027-02-04", late_minutes: 15 },
    ],
    2,
    2026,
  );

  assert.equal(result.dayCount, 28);
  assert.equal(result.rows[0].days.length, 28);
  assert.equal(result.rows[0].days[1], true);
  assert.equal(result.rows[0].days[2], false);
  assert.equal(result.rows[0].recordedDays, 1);
  assert.equal(result.rows[0].lateDays, 1);
});

test("uses leap-year month lengths and matches logs by staff code when no employee id exists", () => {
  const result = buildMonthlyAttendanceRows(
    [{ id: 9, staff_code: "NV-9", name: "Trần Bình" }],
    [{ staff_code: "NV-9", date: "2024-02-29" }],
    2,
    2024,
  );

  assert.equal(result.dayCount, 29);
  assert.equal(result.rows[0].days[28], true);
  assert.equal(result.rows[0].recordedDays, 1);
});

test("rejects invalid month values instead of generating misleading timesheets", () => {
  assert.throws(() => buildMonthlyAttendanceRows([], [], 13, 2026), RangeError);
});
