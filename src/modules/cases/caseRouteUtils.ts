export function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodeCursor(cursor: string): any {
  try {
    const base64 = cursor.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

export function isAssignedToUser(record: any, userName: string | undefined): boolean {
  if (!record || !userName) return false;
  const relatedStaff = Array.isArray(record.relatedStaff) ? record.relatedStaff : [];
  return record.mainAssignee === userName
    || record.partner === userName
    || relatedStaff.includes(userName);
}

export function normalizeIdentityLookup(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

export function normalizeIdentityDate(value: unknown): string {
  const text = String(value || "").trim();
  const dayFirst = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  if (dayFirst) return `${dayFirst[3]}${dayFirst[2].padStart(2, "0")}${dayFirst[1].padStart(2, "0")}`;
  const yearFirst = text.match(/^(\d{4})[/. -](\d{1,2})[/. -](\d{1,2})$/);
  if (yearFirst) return `${yearFirst[1]}${yearFirst[2].padStart(2, "0")}${yearFirst[3].padStart(2, "0")}`;
  return normalizeIdentityLookup(text);
}
