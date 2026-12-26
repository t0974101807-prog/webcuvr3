import assert from "node:assert/strict";
import { test } from "node:test";
import { calculatePayrollTaxes } from "../../components/erp/payrollCalculations";
import { estimatePayroll } from "./payrollEstimator";
import { escapePayslipHtml, getPayslipLines } from "./payslipData";

test("payroll estimate reuses existing insurance and tax calculations without mutating input", () => {
  const input = { gross: 30_000_000, dependents: 1, allowances: 1_000_000, bonus: 500_000, deductions: 200_000 };
  const result = estimatePayroll(input);
  const taxes = calculatePayrollTaxes(input.gross, input.dependents);

  assert.deepEqual(input, { gross: 30_000_000, dependents: 1, allowances: 1_000_000, bonus: 500_000, deductions: 200_000 });
  assert.equal(result.insurance, taxes.insurance);
  assert.equal(result.tax, taxes.tax);
  assert.equal(result.net, input.gross + input.allowances + input.bonus - input.deductions - taxes.insurance - taxes.tax);
});

test("payslip lines use the saved tax, insurance, total, and net values", () => {
  const lines = getPayslipLines({
    gross: 30_000_000,
    insurance: 123,
    tax: 456,
    total_salary: 789,
    net: 111,
  }, "vi");

  assert.equal(lines.find((line) => line.label === "Bảo hiểm")?.value, "123 ₫");
  assert.equal(lines.find((line) => line.label === "Thuế TNCN")?.value, "456 ₫");
  assert.equal(lines.find((line) => line.label === "Tổng lương")?.value, "789 ₫");
  assert.equal(lines.find((line) => line.label === "Thực nhận")?.value, "111 ₫");
});

test("payslip HTML escapes employee-provided text", () => {
  assert.equal(escapePayslipHtml("<img src=x onerror=alert(1)>"), "&lt;img src=x onerror=alert(1)&gt;");
});
