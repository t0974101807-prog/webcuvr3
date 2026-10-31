export function formatLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDateDDMMYYYY(value: string): string {
  const isoDate = normalizeDateOnly(value) || normalizeDateOnly(value.slice(0, 10));
  if (!isoDate) return "";
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function parseLocalDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!dateOnly) return new Date(value);

  const year = Number(dateOnly[1]);
  const month = Number(dateOnly[2]) - 1;
  const day = Number(dateOnly[3]);
  const date = new Date(year, month, day);

  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return new Date(Number.NaN);
  }
  return date;
}

export function toLocalDateKey(value: string | Date): string | null {
  const date = value instanceof Date ? value : parseLocalDate(value);
  return Number.isNaN(date.getTime()) ? null : formatLocalDateISO(date);
}

export function normalizeDateOnly(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : formatLocalDateISO(value);
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const timestamp = excelEpoch + Math.floor(value) * 24 * 60 * 60 * 1000;
    const date = new Date(timestamp);
    if (date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 9999) return null;
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized) return null;

  const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized);
  const vietnameseDate = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(normalized);
  if (isoDate || vietnameseDate) {
    const year = Number(isoDate ? isoDate[1] : vietnameseDate?.[3]);
    const month = Number(isoDate ? isoDate[2] : vietnameseDate?.[2]);
    const day = Number(isoDate ? isoDate[3] : vietnameseDate?.[1]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return formatLocalDateISO(date);
  }

  return null;
}
