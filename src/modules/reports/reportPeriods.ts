export type ReportPeriod = "day" | "week" | "month" | "year";

export interface ReportDateRange {
  startDate: string;
  endDate: string;
}

const REPORT_TIME_ZONE = "Asia/Ho_Chi_Minh";
const DAILY_REPORT_HOUR = 17;

function vietnamDateParts(value: Date): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: REPORT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(value)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getVietnamDate(value = new Date()): string {
  const parts = vietnamDateParts(value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getReportBusinessDate(value: unknown): string | null {
  const date = new Date(String(value ?? ""));
  if (!Number.isFinite(date.getTime())) return null;
  const parts = vietnamDateParts(date);
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  return Number(parts.hour) >= DAILY_REPORT_HOUR ? shiftDate(localDate, 1) : localDate;
}

export function getReportDateRange(period: ReportPeriod, date: string): ReportDateRange | null {
  if (!isValidDate(date)) return null;
  if (period === "day") return { startDate: date, endDate: date };
  if (period === "week") {
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
    const startDate = shiftDate(date, mondayOffset);
    return { startDate, endDate: shiftDate(startDate, 6) };
  }
  if (period === "month") {
    const startDate = `${date.slice(0, 7)}-01`;
    const monthStart = new Date(`${startDate}T00:00:00.000Z`);
    monthStart.setUTCMonth(monthStart.getUTCMonth() + 1);
    return { startDate, endDate: shiftDate(monthStart.toISOString().slice(0, 10), -1) };
  }
  if (period === "year") {
    return { startDate: `${date.slice(0, 4)}-01-01`, endDate: `${date.slice(0, 4)}-12-31` };
  }
  return null;
}

export function canExportDailyReport(date: string, now = new Date()): boolean {
  const today = getVietnamDate(now);
  if (date < today) return true;
  if (date > today) return false;
  const parts = vietnamDateParts(now);
  return Number(parts.hour) >= DAILY_REPORT_HOUR;
}

export function isReportPeriod(value: unknown): value is ReportPeriod {
  return value === "day" || value === "week" || value === "month" || value === "year";
}

export function isReportDate(value: unknown): value is string {
  return typeof value === "string" && isValidDate(value);
}

export function toCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Array<Record<string, unknown>>, headers?: string[]): string {
  const columns = headers ?? Object.keys(rows[0] || {});
  if (!columns.length) return "";
  return [
    columns.map(toCsvCell).join(","),
    ...rows.map((row) => columns.map((column) => toCsvCell(row[column])).join(",")),
  ].join("\r\n");
}
