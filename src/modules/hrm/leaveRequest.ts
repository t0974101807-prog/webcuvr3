export interface LeaveRequestInput {
  leave_type?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  reason?: unknown;
}

function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateLeaveRequest(input: LeaveRequestInput): string | null {
  if (typeof input.leave_type !== "string" || !input.leave_type.trim() || input.leave_type.length > 100) {
    return "Loại nghỉ phép không hợp lệ.";
  }
  if (!isValidDateOnly(input.start_date) || !isValidDateOnly(input.end_date)) {
    return "Ngày bắt đầu và kết thúc phải là ngày hợp lệ.";
  }
  if (input.end_date < input.start_date) {
    return "Ngày kết thúc không được trước ngày bắt đầu.";
  }
  if (input.reason !== undefined && (typeof input.reason !== "string" || input.reason.length > 2000)) {
    return "Lý do nghỉ phép không hợp lệ.";
  }
  return null;
}
