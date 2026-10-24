import test from "node:test";
import assert from "node:assert/strict";
import { getPayrollOverview, isVirtualPayrollRow } from "./payrollOverview";

test("recognizes generated negative-ID payroll rows as unrecorded placeholders", () => {
  assert.equal(isVirtualPayrollRow({ id: -1 }), true);
  assert.equal(isVirtualPayrollRow({ id: 12 }), false);
});

test("does not report virtual payroll placeholders as recorded salary or bonus", () => {
  const overview = getPayrollOverview(
    [
      { id: -1, user_id: 1, user_name: "Staff", net: 0 },
    ],
    [
      { id: -1, user_id: 1, bonus_amount: 0 },
    ],
  );

  assert.equal(overview.highestSalary, null);
  assert.equal(overview.highestBonus, null);
  assert.deepEqual(overview.chartData, []);
});

test("preserves zero values when they come from persisted payroll records", () => {
  const overview = getPayrollOverview(
    [
      { id: 12, user_id: 1, user_name: "Staff", net: 0, is_virtual: false },
      { id: -2, user_id: 2, user_name: "Placeholder", net: 25_000_000, is_virtual: true },
    ],
    [
      { user_id: 1, bonus_amount: 0, is_virtual: false },
      { user_id: 2, bonus_amount: 5_000_000, is_virtual: true },
    ],
  );

  assert.equal(overview.highestSalary, 0);
  assert.equal(overview.highestBonus, 0);
  assert.deepEqual(overview.chartData, [
    { name: "Staff", salary: 0, bonus: 0, total: 0 },
  ]);
});
