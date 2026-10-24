import test from "node:test";
import assert from "node:assert/strict";
import { getSavedPayrollEntries } from "./payrollRecords";

test("excludes employees without a saved payroll from payroll exports", () => {
  const employees = [
    { id: 1, staff_code: "STAFF001", name: "Saved employee" },
    { id: 2, staff_code: "STAFF002", name: "Unpaid employee" },
  ];
  const payrolls = [
    { id: "PAY-1-10-2026", employee_id: "1", staff_code: "STAFF001", net_salary: 0 },
  ];

  assert.deepEqual(getSavedPayrollEntries(employees, payrolls), [
    { employee: employees[0], payroll: payrolls[0] },
  ]);
});

test("does not match payroll to a different employee by a duplicated staff code", () => {
  const employees = [
    { id: 2, staff_code: "STAFF001", name: "Different employee" },
  ];
  const payrolls = [
    { id: "PAY-1-10-2026", employee_id: "1", staff_code: "STAFF001" },
  ];

  assert.deepEqual(getSavedPayrollEntries(employees, payrolls), []);
});
