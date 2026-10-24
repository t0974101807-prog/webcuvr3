import test from "node:test";
import assert from "node:assert/strict";
import { getCurrentPayrollPeriod } from "./payrollPeriod";

test("uses the current local month and year as the payroll period", () => {
  assert.deepEqual(
    getCurrentPayrollPeriod(new Date(2026, 9, 6)),
    { month: "10", year: "2026" },
  );
});

test("advances to January of the new year after December", () => {
  assert.deepEqual(
    getCurrentPayrollPeriod(new Date(2027, 0, 1)),
    { month: "1", year: "2027" },
  );
});
