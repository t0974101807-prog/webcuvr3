export interface AttendanceEmployee {
  id: string | number;
  staff_code?: string | null;
  name: string;
  department?: string | null;
}

export interface AttendanceLog {
  employee_id?: string | number | null;
  staff_code?: string | null;
  date?: string | null;
  late_minutes?: number | string | null;
}

export interface MonthlyAttendanceRow extends AttendanceEmployee {
  days: boolean[];
  recordedDays: number;
  lateDays: number;
}

export function buildMonthlyAttendanceRows(
  employees: AttendanceEmployee[],
  logs: AttendanceLog[],
  month: number,
  year: number,
): { dayCount: number; rows: MonthlyAttendanceRow[] } {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1) {
    throw new RangeError("Invalid attendance month or year.");
  }

  const dayCount = new Date(year, month, 0).getDate();
  const monthlyLogs = logs.filter(log => {
    const date = String(log.date ?? "");
    return date.startsWith(`${year}-${String(month).padStart(2, "0")}-`);
  });

  const rows = employees.map(employee => {
    const employeeIds = new Set([String(employee.id), employee.staff_code && String(employee.staff_code)].filter(Boolean));
    const employeeLogs = monthlyLogs.filter(log => {
      const logId = log.employee_id != null ? String(log.employee_id) : String(log.staff_code ?? "");
      return employeeIds.has(logId);
    });
    const days = Array.from({ length: dayCount }, (_, index) =>
      employeeLogs.some(log => Number(String(log.date).slice(8, 10)) === index + 1),
    );
    const recordedDays = days.filter(Boolean).length;
    const lateDayNumbers = new Set(
      employeeLogs
        .filter(log => Number(log.late_minutes ?? 0) > 0)
        .map(log => Number(String(log.date).slice(8, 10))),
    );

    return {
      ...employee,
      days,
      recordedDays,
      lateDays: lateDayNumbers.size,
    };
  });

  return { dayCount, rows };
}
