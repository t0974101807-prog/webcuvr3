import test from "node:test";
import assert from "node:assert/strict";
import { buildPayrollImportRows, validatePayrollImport } from "./payrollImport";

test("parses explicit Vietnamese-formatted VND amounts without inventing payroll values", () => {
  const result = buildPayrollImportRows(
    [{
      "Mã Nhân Sự": "NV-1",
      "Lương Cơ Bản (Gross)": "20.000.000 ₫",
      "Phụ Cấp": "0",
      "Khấu Trừ BHXH": "2.100.000",
      "PIT (Thuế TNCN)": 0,
      "Thực Nhận (Net)": "17.900.000",
    }],
    [{ id: 1, staff_code: "NV-1", name: "Nguyễn An" }],
    10,
    2026,
  );

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.payrolls, [{
    employee_id: "1",
    month: 10,
    year: 2026,
    base_salary: 20_000_000,
    allowance: 0,
    insurance: 2_100_000,
    tax: 0,
    net_salary: 17_900_000,
    status: "Pending",
  }]);
});

test("rejects a whole import when required payroll amounts are missing or invalid", () => {
  const result = buildPayrollImportRows(
    [{ "Mã Nhân Sự": "NV-1", "Lương Cơ Bản (Gross)": "not a salary" }],
    [{ id: 1, staff_code: "NV-1", name: "Nguyễn An" }],
    10,
    2026,
  );

  assert.deepEqual(result.payrolls, []);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Lương Cơ Bản/);
  assert.match(result.errors[0], /Thực Nhận/);
});

test("does not fall back to an employee name when an explicitly supplied staff code is unknown", () => {
  const result = buildPayrollImportRows(
    [{
      "Mã Nhân Sự": "NV-UNKNOWN",
      "Họ và Tên": "Nguyễn An",
      "Lương Cơ Bản (Gross)": 1,
      "Phụ Cấp": 0,
      "Khấu Trừ BHXH": 0,
      "PIT (Thuế TNCN)": 0,
      "Thực Nhận (Net)": 1,
    }],
    [{ id: 1, staff_code: "NV-1", name: "Nguyễn An" }],
    10,
    2026,
  );

  assert.equal(result.payrolls.length, 0);
  assert.equal(result.errors[0].includes("không khớp"), true);
});

test("validates persisted payroll import values instead of silently coercing invalid values to zero", () => {
  assert.equal(validatePayrollImport([{ employee_id: "1", base_salary: 100, allowance: 0, insurance: 0, tax: 0, net_salary: 100 }], 10, 2026), null);
  assert.match(
    validatePayrollImport([{ employee_id: "1", base_salary: "invalid", allowance: 0, insurance: 0, tax: 0, net_salary: 100 }], 10, 2026) || "",
    /base_salary/,
  );
});
