export interface PayrollPayslipRecord {
  id?: number | string;
  is_virtual?: boolean;
  user_id?: number;
  user_name?: string;
  staff_code?: string;
  title?: string;
  branch?: string;
  month?: number;
  year?: number;
  working_days?: number;
  gross?: number;
  food_allowance?: number;
  gas_allowance?: number;
  phone_allowance?: number;
  other_benefits?: number;
  bonus?: number;
  violations?: number;
  insurance?: number;
  tax?: number;
  total_salary?: number;
  net?: number;
}

export interface PayslipLine {
  label: string;
  value: string;
  kind?: "deduction" | "total";
}

export function getPayslipLines(
  payroll: PayrollPayslipRecord,
  language: "vi" | "en",
): PayslipLine[] {
  const locale = language === "vi" ? "vi-VN" : "en-US";
  const money = (value: number | undefined) =>
    `${Number(value || 0).toLocaleString(locale)} ₫`;

  return [
    { label: language === "vi" ? "Lương cơ bản" : "Base salary", value: money(payroll.gross) },
    { label: language === "vi" ? "Phụ cấp ăn trưa" : "Meal allowance", value: money(payroll.food_allowance) },
    { label: language === "vi" ? "Phụ cấp xăng xe" : "Transport allowance", value: money(payroll.gas_allowance) },
    { label: language === "vi" ? "Phụ cấp điện thoại" : "Phone allowance", value: money(payroll.phone_allowance) },
    { label: language === "vi" ? "Phúc lợi khác" : "Other benefits", value: money(payroll.other_benefits) },
    { label: language === "vi" ? "Thưởng" : "Bonus", value: money(payroll.bonus) },
    { label: language === "vi" ? "Vi phạm / khấu trừ" : "Penalties / deductions", value: money(payroll.violations), kind: "deduction" },
    { label: language === "vi" ? "Bảo hiểm" : "Insurance", value: money(payroll.insurance), kind: "deduction" },
    { label: language === "vi" ? "Thuế TNCN" : "Personal income tax", value: money(payroll.tax), kind: "deduction" },
    { label: language === "vi" ? "Tổng lương" : "Total salary", value: money(payroll.total_salary), kind: "total" },
    { label: language === "vi" ? "Thực nhận" : "Net pay", value: money(payroll.net), kind: "total" },
  ];
}

export function escapePayslipHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] || character);
}
