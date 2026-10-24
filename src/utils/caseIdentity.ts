import { formatCaseCode, isLegacyCaseCode } from "./formatCaseCode";

type CaseRecord = object;

type CaseIdentityResolution<T> =
  | { status: "found"; record: T }
  | { status: "not_found" }
  | { status: "ambiguous" };

function normalized(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function field(record: CaseRecord, name: string): unknown {
  return Object.getOwnPropertyDescriptor(record, name)?.value;
}

export function getStableCaseId(record: CaseRecord): string {
  for (const name of ["systemId", "system_id", "id"]) {
    const value = field(record, name);
    if (typeof value === "string" || typeof value === "number") {
      const stableId = String(value).trim();
      if (stableId) return stableId;
    }
  }
  return "";
}

function uniqueRecords<T extends CaseRecord>(records: T[]): T[] {
  const unique = new Map<string, T>();
  for (const record of records) {
    const key = normalized(field(record, "systemId")) ||
      normalized(field(record, "system_id")) ||
      normalized(field(record, "id"));
    if (key && !unique.has(key)) unique.set(key, record);
  }
  return [...unique.values()];
}

function resolveUnique<T extends CaseRecord>(matches: T[]): CaseIdentityResolution<T> {
  const distinct = uniqueRecords(matches);
  if (distinct.length === 0) return { status: "not_found" };
  if (distinct.length > 1) return { status: "ambiguous" };
  return { status: "found", record: distinct[0] };
}

function caseCodeToken(value: unknown): string {
  if (typeof value !== "string") return "";
  const formatted = formatCaseCode(value);
  return formatted === "—" ? "" : formatted.toLowerCase();
}

export function resolveCaseIdentity<T extends CaseRecord>(
  records: T[],
  identifier: string
): CaseIdentityResolution<T> {
  const token = normalized(identifier);
  const canonicalCaseToken = caseCodeToken(identifier);
  if (!token && !canonicalCaseToken) return { status: "not_found" };

  const systemIdMatches = records.filter((record) =>
    [field(record, "systemId"), field(record, "system_id")].some((value) => normalized(value) === token)
  );
  if (systemIdMatches.length) return resolveUnique(systemIdMatches);

  const recordIdMatches = records.filter((record) => {
    const id = field(record, "id");
    return !isLegacyCaseCode(id) && normalized(id) === token;
  });
  if (recordIdMatches.length) return resolveUnique(recordIdMatches);

  const caseCodeMatches = canonicalCaseToken
    ? records.filter((record) =>
        ["code", "caseCode", "case_code"].some((name) => caseCodeToken(field(record, name)) === canonicalCaseToken)
      )
    : [];
  if (caseCodeMatches.length) return resolveUnique(caseCodeMatches);

  const legacyCaseCodeMatches = records.filter((record) =>
    ["id", "contractId", "contract_id"].map((name) => field(record, name))
      .some((value) => isLegacyCaseCode(value) && caseCodeToken(value) === canonicalCaseToken)
  );
  return resolveUnique(legacyCaseCodeMatches);
}
