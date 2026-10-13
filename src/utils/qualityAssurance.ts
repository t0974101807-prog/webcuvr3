import { mapRoleToDb } from "./role";

export const QA_REVIEW_ROLES = [
  "admin",
  "director",
  "deputyDirector",
  "controller",
  "prosecutor",
] as const;

export type QaEvaluationReadScope =
  | { kind: "all" }
  | { kind: "own"; userId: string };

export function canReviewQaEvaluations(role: string | undefined): boolean {
  return (QA_REVIEW_ROLES as readonly string[]).includes(mapRoleToDb(role));
}

export function getQaEvaluationReadScope(
  role: string | undefined,
  userId: string | number | undefined,
): QaEvaluationReadScope | null {
  if (canReviewQaEvaluations(role)) return { kind: "all" };
  const normalizedUserId = String(userId ?? "").trim();
  return normalizedUserId ? { kind: "own", userId: normalizedUserId } : null;
}

export function findUniqueQaStaff<T extends { id: string | number; name: string | null }>(
  name: string | undefined,
  staff: T[],
): T | null {
  const normalizedName = normalizeStaffName(name);
  if (!normalizedName) return null;

  const matches = staff.filter((candidate) => normalizeStaffName(candidate.name) === normalizedName);
  return matches.length === 1 ? matches[0] : null;
}

export function getQaEvaluationSyncDisposition(
  status: number,
): "success" | "defer" | "retry" {
  if (status === 401 || status === 403) return "defer";
  return status >= 200 && status < 300 ? "success" : "retry";
}

function normalizeStaffName(value: string | null | undefined): string {
  return String(value ?? "").normalize("NFC").trim().toLocaleLowerCase("vi");
}
