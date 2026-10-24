export function buildLeaveReadScope(
  canViewAll: boolean,
  employeeId: unknown,
): { clause: string; params: Record<string, string> } {
  if (canViewAll) {
    return { clause: "", params: {} };
  }

  return {
    clause: "l.employee_id = @employeeId",
    params: { employeeId: String(employeeId ?? "") },
  };
}
