import test from "node:test";
import assert from "node:assert/strict";
import { validateLeaveRequest } from "./leaveRequest";

test("accepts valid date-only leave requests including leap day", () => {
  assert.equal(validateLeaveRequest({
    leave_type: "Phép năm",
    start_date: "2024-02-29",
    end_date: "2024-03-01",
    reason: "Việc cá nhân",
  }), null);
});

test("rejects impossible calendar dates and reversed date ranges", () => {
  assert.match(validateLeaveRequest({
    leave_type: "Phép năm",
    start_date: "2026-02-29",
    end_date: "2026-03-01",
  }) || "", /ngày hợp lệ/);
  assert.match(validateLeaveRequest({
    leave_type: "Phép năm",
    start_date: "2026-10-10",
    end_date: "2026-10-09",
  }) || "", /không được trước/);
});

test("rejects empty leave types and overly long reasons", () => {
  assert.match(validateLeaveRequest({
    leave_type: " ",
    start_date: "2026-10-01",
    end_date: "2026-10-02",
  }) || "", /Loại nghỉ/);
  assert.match(validateLeaveRequest({
    leave_type: "Phép năm",
    start_date: "2026-10-01",
    end_date: "2026-10-02",
    reason: "x".repeat(2001),
  }) || "", /Lý do/);
});
