import { formatLocalDateISO, parseLocalDate, toLocalDateKey } from "../../utils/dateFormat";

export interface DashboardRecordSummary {
  total: number;
  activeCases: number;
  completedCases: number;
  pendingReview: number;
  overdueCases: number;
  totalRevenue: number;
  assignedRecords: number;
  unassignedRecords: number;
  todayRecords: number;
  domainBreakdown: Array<{ key: string; total: number; active: number; overdue: number }>;
  moduleBreakdown: Array<{ name: string; count: number; share: number }>;
  monthlyTrend: Array<{ year: number; month: number; records: number; revenue: number }>;
}

export function countRecentTimestampedEvents(
  events: readonly { timestamp?: unknown }[],
  now = Date.now(),
  windowMs = 24 * 60 * 60 * 1000,
): number {
  const cutoff = now - windowMs;
  return events.filter((event) => {
    if (typeof event.timestamp !== "string") return false;
    const timestamp = Date.parse(event.timestamp);
    return Number.isFinite(timestamp) && timestamp >= cutoff && timestamp <= now;
  }).length;
}

export function isOnLocalDay(value: unknown, referenceDate = new Date()): boolean {
  if (typeof value !== "string" || !value.trim() || !Number.isFinite(referenceDate.getTime())) return false;

  const timestamp = value.trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(timestamp) ? parseLocalDate(timestamp) : new Date(timestamp);
  return Number.isFinite(date.getTime())
    && date.getFullYear() === referenceDate.getFullYear()
    && date.getMonth() === referenceDate.getMonth()
    && date.getDate() === referenceDate.getDate();
}

export function isNewDeviceLoginAudit(details: unknown): boolean {
  if (typeof details !== "string") return false;
  try {
    const parsed: unknown = JSON.parse(details);
    return !!parsed && typeof parsed === "object" && "isNewDevice" in parsed
      && (parsed as { isNewDevice?: unknown }).isNewDevice === true;
  } catch {
    return false;
  }
}

export function filterDashboardStatsRecords<T extends object>(records: readonly T[]): T[] {
  return records.filter((record) => {
    const fields = record as Record<string, unknown>;
    const status = String(fields.status ?? "").trim().toLowerCase();
    const isExcluded = fields.excludeFromDashboardStats === true || fields.excludeFromDashboardStats === 1;
    const isDeleted = fields.deleted === true || fields.deleted === 1 || fields.is_deleted === true || fields.is_deleted === 1;
    const isTrashed = ["trashed", "trash", "deleted", "đã xóa", "đã xoá"].includes(status);

    return !isExcluded && !isDeleted && !isTrashed;
  });
}

export function deduplicateDashboardStatsRecords<T extends object>(records: readonly T[]): T[] {
  const uniqueRecords = new Map<string, T>();

  records.forEach((record, index) => {
    const fields = record as Record<string, unknown>;
    const identity = [fields.systemId, fields.system_id, fields.masterId, fields.master_id, fields.id]
      .find((value) => value !== undefined && value !== null && String(value).trim() !== "");
    const key = identity === undefined ? `unkeyed:${index}` : `identity:${String(identity).trim()}`;

    if (!uniqueRecords.has(key)) uniqueRecords.set(key, record);
  });

  return Array.from(uniqueRecords.values());
}

export function getDashboardStatsRecords<T extends object>(records: readonly T[]): T[] {
  const identifiedRecords = filterDashboardStatsRecords(records).filter((record) => {
    const fields = record as Record<string, unknown>;
    return [fields.id, fields.systemId]
      .some((value) => value !== undefined && value !== null && String(value).trim() !== "");
  });

  return deduplicateDashboardStatsRecords(identifiedRecords);
}

const ACTIVE_STATUSES = ["đang giải quyết", "processing", "in progress", "tiếp nhận", "đang xử lý"];
const COMPLETED_STATUSES = ["hoàn thành", "completed", "đã hoàn thành"];
const PENDING_STATUSES = ["chờ duyệt", "pending", "draft", "nháp", "waiting"];
const OVERDUE_STATUSES = ["quá hạn", "overdue", "late", "chậm", "delay"];

function matchesStatus(record: Record<string, unknown>, statuses: string[]): boolean {
  const status = String(record.status ?? "").trim().toLowerCase();
  return statuses.includes(status);
}

function recordAmount(record: Record<string, unknown>): number {
  const value = String(record.feeAmount ?? record.revenue ?? record.retainerPaid ?? 0).trim().replace(/[^0-9,.-]/g, "");
  if (!value) return 0;

  const lastSeparator = Math.max(value.lastIndexOf("."), value.lastIndexOf(","));
  const hasBothSeparators = value.includes(".") && value.includes(",");
  if (hasBothSeparators) {
    const integer = value.slice(0, lastSeparator).replace(/[.,]/g, "");
    const fraction = value.slice(lastSeparator + 1).replace(/[.,]/g, "");
    return Number(`${integer}.${fraction}`) || 0;
  }

  const separator = value.includes(".") ? "." : value.includes(",") ? "," : null;
  if (!separator) return Number(value) || 0;

  const groups = value.split(separator);
  const isThousandsGrouped = groups.length > 1 && groups.slice(1).every((group) => group.length === 3);
  const normalized = isThousandsGrouped ? groups.join("") : value.replace(separator, ".");
  return Number(normalized) || 0;
}

function recordDate(record: Record<string, unknown>): Date | null {
  const value = record.date ?? record.created_at ?? record.createdAt;
  if (typeof value !== "string" || !value.trim()) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  const date = dateOnly ? parseLocalDate(value.trim()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function recordDomain(record: Record<string, unknown>): string | null {
  const candidates = [record.module, record.domain, record.practice_area, record.category, record.type, record.caseType];
  const domains: Record<string, string[]> = {
    litigation: ["litigation", "tranh tung", "hinh su", "dan su", "hanh chinh", "khieu nai", "phuc tham", "criminal", "civil"],
    consultation: ["consultation", "tu van", "advisory", "counseling"],
    representation: ["representation", "dai dien", "ngoai to tung"],
    compliance: ["compliance", "phap che", "noi bo", "tuan thu"],
    arbitration: ["arbitration", "mediation", "trong tai", "hoa giai"],
  };

  for (const candidate of candidates) {
    const text = normalizeText(candidate);
    if (!text) continue;
    const match = Object.entries(domains).find(([, terms]) =>
      terms.some((term) => text === term || text.startsWith(`${term} `)),
    );
    if (match) return match[0];
  }
  return null;
}

function recordModule(record: Record<string, unknown>): string {
  const text = normalizeText(record.module ?? record.practice_area ?? record.category ?? record.type ?? record.caseType ?? record.domain ?? "Khác");
  if (text.includes("hinh su") || text.includes("criminal") || text.includes("litigation")) return "criminal";
  if (text.includes("dan su") || text.includes("civil") || text.includes("representation")) return "civil";
  if (text.includes("hon nhan") || text.includes("family")) return "family";
  if (text.includes("doanh nghiep") || text.includes("corporate") || text.includes("compliance")) return "corporate";
  if (text.includes("thue") || text.includes("tax") || text.includes("finance")) return "tax";
  if (text.includes("nhan su") || text === "hr" || text.includes("employment")) return "hr";
  if (text.includes("dat dai") || text.includes("land")) return "land";
  if (text.includes("hoa giai") || text.includes("mediation") || text.includes("arbitration")) return "mediation";
  return String(record.module ?? record.practice_area ?? record.category ?? record.type ?? record.caseType ?? record.domain ?? "Khác").trim() || "Khác";
}

export function summarizeDashboardRecords(records: readonly object[], now = new Date()): DashboardRecordSummary {
  const activeRecords = getDashboardStatsRecords(records);
  const summary: DashboardRecordSummary = {
    total: activeRecords.length,
    activeCases: 0,
    completedCases: 0,
    pendingReview: 0,
    overdueCases: 0,
    totalRevenue: 0,
    assignedRecords: 0,
    unassignedRecords: 0,
    todayRecords: 0,
    domainBreakdown: ["litigation", "consultation", "representation", "compliance", "arbitration"].map((key) => ({ key, total: 0, active: 0, overdue: 0 })),
    moduleBreakdown: [],
    monthlyTrend: Array.from({ length: 6 }, (_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return { year: monthDate.getFullYear(), month: monthDate.getMonth() + 1, records: 0, revenue: 0 };
    }),
  };
  const domainCounts = new Map(summary.domainBreakdown.map((domain) => [domain.key, domain]));
  const moduleCounts = new Map<string, number>();
  const todayKey = formatLocalDateISO(now);

  for (const record of activeRecords) {
    const fields = record as Record<string, unknown>;
    const isActive = matchesStatus(fields, ACTIVE_STATUSES);
    const isOverdue = matchesStatus(fields, OVERDUE_STATUSES);
    const amount = recordAmount(fields);
    const assigned = String(fields.mainAssignee ?? fields.assignee ?? "").trim() !== "";

    if (isActive) summary.activeCases += 1;
    if (matchesStatus(fields, COMPLETED_STATUSES)) summary.completedCases += 1;
    if (matchesStatus(fields, PENDING_STATUSES)) summary.pendingReview += 1;
    if (isOverdue) summary.overdueCases += 1;
    if (assigned) summary.assignedRecords += 1;
    summary.totalRevenue += amount;

    const domain = recordDomain(fields);
    const domainSummary = domain ? domainCounts.get(domain) : undefined;
    if (domainSummary) {
      domainSummary.total += 1;
      if (isActive) domainSummary.active += 1;
      if (isOverdue) domainSummary.overdue += 1;
    }

    const module = recordModule(fields);
    moduleCounts.set(module, (moduleCounts.get(module) ?? 0) + 1);

    const date = recordDate(fields);
    if (date) {
      const monthly = summary.monthlyTrend.find((item) => item.year === date.getFullYear() && item.month === date.getMonth() + 1);
      if (monthly) {
        monthly.records += 1;
        monthly.revenue += amount / 1_000_000;
      }
      const dateValue = fields.date ?? fields.created_at ?? fields.createdAt;
      if (typeof dateValue === "string" && toLocalDateKey(dateValue) === todayKey) summary.todayRecords += 1;
    }
  }

  summary.unassignedRecords = summary.total - summary.assignedRecords;
  summary.moduleBreakdown = Array.from(moduleCounts, ([name, count]) => ({
    name,
    count,
    share: summary.total ? Math.round((count / summary.total) * 100) : 0,
  })).sort((left, right) => right.count - left.count);

  return summary;
}
