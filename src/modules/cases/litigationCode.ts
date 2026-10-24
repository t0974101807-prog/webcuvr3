import type Database from "better-sqlite3";
import { formatCaseCode } from "../../utils/formatCaseCode";

export function extractStoredCaseCodes(serializedRecords: string[], caseCodes: string[] = []): string[] {
  const codes: string[] = [];
  for (const serialized of serializedRecords) {
    const data = JSON.parse(serialized);
    for (const value of [data.code, data.caseCode, data.case_code]) {
      const formatted = formatCaseCode(value);
      if (formatted !== "—") codes.push(formatted);
    }
    const formattedId = formatCaseCode(data.id);
    if (formattedId !== "—") codes.push(formattedId);
  }
  return [...codes, ...caseCodes.map((code) => formatCaseCode(code)).filter((code) => code !== "—")];
}

export function persistCaseCodeIfColumnExists(db: Database.Database, recordId: string, code: string): boolean {
  const columns = db.prepare("PRAGMA table_info(cases)").all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === "code")) return false;

  const updated = db.prepare("UPDATE cases SET code = ? WHERE id = ?").run(code, recordId);
  if (updated.changes === 0) {
    db.prepare("INSERT INTO cases (id, code) VALUES (?, ?)").run(recordId, code);
  }
  return true;
}

export function getNextLitigationSequence(codes: string[], year: number): number {
  const sequences = codes.flatMap((code) => {
    const match = String(code || "").match(/-(20\d{2})-(\d{1,6})$/i);
    if (!match || Number(match[1]) !== year) return [];
    const sequence = Number(match[2]);
    return Number.isFinite(sequence) && sequence > 0 ? [sequence] : [];
  });
  return Math.max(0, ...sequences) + 1;
}

export function withLitigationCodeAllocation<T>(
  db: Database.Database,
  generateCode: () => string,
  persist: (code: string) => T
): { code: string; result: T } {
  const transaction = db.transaction(() => {
    const code = generateCode();
    return { code, result: persist(code) };
  });
  return transaction.immediate();
}
