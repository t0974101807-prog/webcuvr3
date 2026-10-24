export type AttendanceRecordState = {
  check_in?: unknown;
  check_out?: unknown;
} | null;

export type AttendanceAction = "CHECK_IN" | "CHECK_OUT";

export function resolveAttendanceAction(
  record: AttendanceRecordState,
  requestedType: unknown,
): AttendanceAction | null {
  if (requestedType === "check-in") {
    return record ? null : "CHECK_IN";
  }

  if (requestedType === "check-out" && record?.check_in && !record.check_out) {
    return "CHECK_OUT";
  }

  return null;
}
