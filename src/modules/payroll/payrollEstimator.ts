import { calculatePayrollTaxes } from "../../components/erp/payrollCalculations";

export interface PayrollEstimateInput {
  gross: number;
  dependents: number;
  allowances?: number;
  bonus?: number;
  deductions?: number;
}

export function estimatePayroll(input: PayrollEstimateInput) {
  const gross = Math.max(0, Number(input.gross) || 0);
  const dependents = Math.max(0, Math.floor(Number(input.dependents) || 0));
  const allowances = Math.max(0, Number(input.allowances) || 0);
  const bonus = Math.max(0, Number(input.bonus) || 0);
  const deductions = Math.max(0, Number(input.deductions) || 0);
  const { insurance, tax } = calculatePayrollTaxes(gross, dependents);

  return {
    insurance,
    tax,
    net: gross + allowances + bonus - deductions - insurance - tax,
  };
}
