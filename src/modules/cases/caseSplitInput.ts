export interface CaseSplitInput {
  caseId: string;
  employeeId: string;
  percent: number;
}

function parseIdentifier(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const identifier = String(value).trim();
  return identifier.length > 0 && identifier.length <= 120 ? identifier : null;
}

function isInputRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCaseSplitInput(value: unknown): CaseSplitInput | null {
  if (!isInputRecord(value)) return null;
  const input = value;
  const caseId = parseIdentifier(input.case_id);
  const employeeId = parseIdentifier(input.employee_id);
  const rawPercent = input.percent;
  if (
    caseId === null ||
    employeeId === null ||
    (typeof rawPercent !== "number" && typeof rawPercent !== "string") ||
    (typeof rawPercent === "string" && rawPercent.trim().length === 0)
  ) {
    return null;
  }
  const percent = Number(rawPercent);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  return { caseId, employeeId, percent };
}
