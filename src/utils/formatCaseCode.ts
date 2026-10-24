export function normalizeCaseCode(rawCode?: string): string {
  if (typeof rawCode !== "string") return "";

  const cleaned = rawCode
    .normalize("NFKC")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[()]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";

  const match = cleaned.match(/^([\p{L}]+)[\s:.-]*([0-9]{4})[\s:.-]*([0-9]{1,6})$/u);
  if (!match) return "";

  const [, prefix, year, sequence] = match;
  return `${prefix.toUpperCase()}-${year}-${String(sequence).padStart(3, "0")}`;
}

export function formatCaseCode(rawCode?: string): string {
  const candidate = normalizeCaseCode(rawCode);
  return /^[\p{L}]+-20\d{2}-\d{1,6}$/u.test(candidate) ? candidate : "—";
}

export function isLegacyCaseCode(value: unknown): value is string {
  return typeof value === "string" && formatCaseCode(value) !== "—";
}

export function getCanonicalCaseCode(record: Record<string, unknown>): string {
  for (const field of ["code", "caseCode", "case_code", "systemId", "id"]) {
    const value = record[field];
    if (typeof value !== "string") continue;
    const formatted = formatCaseCode(value);
    if (formatted !== "—") return formatted;
  }
  return "—";
}
