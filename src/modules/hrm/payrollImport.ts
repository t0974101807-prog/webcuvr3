export interface PayrollImportEmployee {
  id: string | number;
  staff_code?: string | null;
  name: string;
}

export interface PayrollImportRow {
  id?: string;
  employee_id: string;
  month: number;
  year: number;
  base_salary: number;
  allowance: number;
  insurance: number;
  tax: number;
  net_salary: number;
  status: string;
}

const amountFields = [
  {
    key: "base_salary",
    labels: ["Lương Cơ Bản (Gross)", "Lương Cơ Bản", "base_salary"],
  },
  { key: "allowance", labels: ["Phụ Cấp", "allowance"] },
  { key: "insurance", labels: ["Khấu Trừ BHXH", "insurance"] },
  { key: "tax", labels: ["PIT (Thuế TNCN)", "PIT", "tax"] },
  { key: "net_salary", labels: ["Thực Nhận (Net)", "Thực Nhận", "net_salary"] },
] as const;

const allowedStatuses = new Set(["Draft", "Pending", "Approved", "Rejected"]);

function readAmount(row: Record<string, unknown>, labels: readonly string[]): number | null {
  const label = labels.find(candidate => Object.hasOwn(row, candidate));
  if (!label) return null;

  const value = row[label];
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string" || value.trim() === "") return null;

  const normalized = value.replace(/[₫đ\s]/gi, "");
  if (!/^(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(normalized)) return null;
  const amount = Number(normalized.replace(/[.,]/g, ""));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function buildPayrollImportRows(
  rows: Array<Record<string, unknown>>,
  employees: PayrollImportEmployee[],
  month: number,
  year: number,
): { payrolls: PayrollImportRow[]; errors: string[] } {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) {
    return { payrolls: [], errors: ["Tháng hoặc năm bảng lương không hợp lệ."] };
  }
  if (rows.length > 1000) {
    return { payrolls: [], errors: ["Tệp nhập vượt quá giới hạn 1.000 nhân sự mỗi lần."] };
  }

  const payrolls: PayrollImportRow[] = [];
  const errors: string[] = [];
  const importedEmployeeIds = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const staffCode = String(row["Mã Nhân Sự"] ?? row["Mã NS"] ?? row["staff_code"] ?? "").trim();
    const name = String(row["Họ và Tên"] ?? row["name"] ?? "").trim();
    const matches = staffCode
      ? employees.filter(employee => String(employee.staff_code ?? "").trim() === staffCode)
      : employees.filter(employee => name && employee.name.trim() === name);

    if (matches.length !== 1) {
      errors.push(`Dòng ${rowNumber}: mã nhân sự/tên không khớp duy nhất với hồ sơ nhân sự.`);
      return;
    }

    const employeeId = String(matches[0].id);
    if (importedEmployeeIds.has(employeeId)) {
      errors.push(`Dòng ${rowNumber}: nhân sự bị trùng trong tệp nhập.`);
      return;
    }

    const baseSalary = readAmount(row, amountFields[0].labels);
    const allowance = readAmount(row, amountFields[1].labels);
    const insurance = readAmount(row, amountFields[2].labels);
    const tax = readAmount(row, amountFields[3].labels);
    const netSalary = readAmount(row, amountFields[4].labels);
    if (baseSalary === null || allowance === null || insurance === null || tax === null || netSalary === null) {
      const amounts = [baseSalary, allowance, insurance, tax, netSalary];
      const missingFields = amountFields
        .filter((_field, fieldIndex) => amounts[fieldIndex] === null)
        .map(field => field.labels[0]);
      errors.push(`Dòng ${rowNumber}: thiếu hoặc sai số tiền ở các cột ${missingFields.join(", ")}.`);
      return;
    }

    const statusValue = String(row["Trạng Thái"] ?? row.status ?? "Pending").trim() || "Pending";
    if (!allowedStatuses.has(statusValue)) {
      errors.push(`Dòng ${rowNumber}: trạng thái bảng lương không hợp lệ.`);
      return;
    }

    importedEmployeeIds.add(employeeId);
    payrolls.push({
      employee_id: employeeId,
      month,
      year,
      base_salary: baseSalary,
      allowance,
      insurance,
      tax,
      net_salary: netSalary,
      status: statusValue,
    });
  });

  return { payrolls: errors.length > 0 ? [] : payrolls, errors };
}

export function validatePayrollImport(
  payrolls: unknown,
  month: unknown,
  year: unknown,
): string | null {
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  if (!Number.isInteger(parsedMonth) || parsedMonth < 1 || parsedMonth > 12 ||
      !Number.isInteger(parsedYear) || parsedYear < 2000) {
    return "Tháng hoặc năm bảng lương không hợp lệ.";
  }
  if (!Array.isArray(payrolls) || payrolls.length === 0) {
    return "Danh sách bảng lương nhập không được để trống.";
  }
  if (payrolls.length > 1000) return "Tệp nhập vượt quá giới hạn 1.000 nhân sự mỗi lần.";

  const employeeIds = new Set<string>();
  for (const [index, payroll] of payrolls.entries()) {
    if (!payroll || typeof payroll !== "object") return `Dòng ${index + 2}: dữ liệu không hợp lệ.`;
    const entry = payroll as Record<string, unknown>;
    const employeeId = String(entry.employee_id ?? "").trim();
    if (!employeeId) return `Dòng ${index + 2}: thiếu mã nhân sự.`;
    if (employeeIds.has(employeeId)) return `Dòng ${index + 2}: nhân sự bị trùng trong tệp nhập.`;
    employeeIds.add(employeeId);

    for (const field of ["base_salary", "allowance", "insurance", "tax", "net_salary"] as const) {
      const value = entry[field];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return `Dòng ${index + 2}: ${field} phải là số không âm hợp lệ.`;
      }
    }
    if (!allowedStatuses.has(String(entry.status ?? "Pending"))) {
      return `Dòng ${index + 2}: trạng thái bảng lương không hợp lệ.`;
    }
  }
  return null;
}
