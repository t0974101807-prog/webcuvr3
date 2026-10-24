type CaseLike = {
  practice_area?: unknown;
  category?: unknown;
  type?: unknown;
  status?: unknown;
  updated_at?: unknown;
  created_at?: unknown;
  createdAt?: unknown;
  intake_date?: unknown;
  completed_at?: unknown;
  completedAt?: unknown;
  resolved_at?: unknown;
  closed_at?: unknown;
  end_date?: unknown;
  revenue?: unknown;
  fee?: unknown;
  feeAmount?: unknown;
  value?: unknown;
  paidAmount?: unknown;
  collectedAmount?: unknown;
  paid?: unknown;
};

type PersonnelLike = {
  department?: unknown;
};

export interface DistributionStat {
  name: string;
  count: number;
  color: string;
}

export interface MonthlyCaseTrendStat {
  month: string;
  newCases: number;
  doneCases: number;
}

export interface CaseFinancialSummary {
  billed: number | null;
  collected: number | null;
  outstanding: number | null;
  recoveryRate: number | null;
}

type AssignedCaseLike = Record<string, unknown>;

const caseDomains = [
  { key: "litigation", name: "Tranh tụng", color: "#a855f7", keywords: ["tranh tung", "litigation", "dan su", "hinh su", "to tung", "doanh nghiep", "lao dong"] },
  { key: "consultation", name: "Tư vấn Pháp luật", color: "#3b82f6", keywords: ["tu van", "consultation", "advisory", "phap luat"] },
  { key: "representation", name: "Đại diện Ngoài tố tụng", color: "#06b6d4", keywords: ["dai dien", "representation", "ngoai to tung"] },
  { key: "compliance", name: "Pháp chế & Nội bộ", color: "#10b981", keywords: ["phap che", "compliance", "tuan thu", "noi bo"] },
  { key: "arbitration", name: "Trọng tài & Hòa giải", color: "#f59e0b", keywords: ["trong tai", "hoa giai", "arbitration", "mediation"] }
] as const;

function normalizeCategory(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveCaseDomain(record: CaseLike): typeof caseDomains[number]["key"] | null {
  const category = normalizeCategory(record.practice_area || record.category || record.type);
  if (!category) return null;
  return caseDomains.find(domain => domain.keywords.some(keyword => category.includes(keyword)))?.key ?? null;
}

export function getCaseDomainKey(record: CaseLike): string {
  return resolveCaseDomain(record) ?? "unclassified";
}

export function buildCaseDomainStats(records: CaseLike[]): DistributionStat[] {
  const counts = new Map<string, number>(caseDomains.map(domain => [domain.key, 0]));
  let unclassified = 0;

  for (const record of records) {
    const domain = resolveCaseDomain(record);
    if (domain) counts.set(domain, (counts.get(domain) ?? 0) + 1);
    else unclassified += 1;
  }

  const stats: DistributionStat[] = caseDomains.map(domain => ({
    name: domain.name,
    count: counts.get(domain.key) ?? 0,
    color: domain.color
  }));

  if (unclassified > 0) {
    stats.push({ name: "Chưa phân loại", count: unclassified, color: "#64748b" });
  }

  return stats;
}

export function buildPersonnelDepartmentStats(users: PersonnelLike[]): DistributionStat[] {
  const counts = new Map<string, number>();
  for (const user of users) {
    const department = String(user.department ?? "").trim() || "Chưa phân loại";
    counts.set(department, (counts.get(department) ?? 0) + 1);
  }

  const colors = ["#a855f7", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b", "#64748b"];
  return [...counts.entries()].map(([name, count], index) => ({
    name,
    count,
    color: colors[index % colors.length]
  }));
}

export function getCaseStatusCounts(records: CaseLike[]) {
  const completedStatuses = new Set(["hoàn thành", "đã duyệt"]);
  const inProgressStatuses = new Set(["đang xử lý", "thụ lý", "chờ duyệt", "đang tranh tụng"]);
  let completed = 0;
  let inProgress = 0;

  for (const record of records) {
    const status = String(record.status ?? "").trim().toLowerCase();
    if (completedStatuses.has(status)) completed += 1;
    else if (inProgressStatuses.has(status)) inProgress += 1;
  }

  return {
    completed,
    inProgress,
    pending: Math.max(0, records.length - completed - inProgress)
  };
}

function parseRecordDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) return null;
  const date = value instanceof Date
    ? value
    : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
      : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function buildCaseMonthlyTrendStats(
  records: CaseLike[],
  referenceDate = new Date(),
  monthCount = 6
): MonthlyCaseTrendStat[] {
  if (Number.isNaN(referenceDate.getTime()) || !Number.isInteger(monthCount) || monthCount <= 0) return [];

  const firstMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - monthCount + 1, 1);
  const months = Array.from({ length: monthCount }, (_, index) => {
    const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    return {
      key,
      month: `T${date.getMonth() + 1}/${date.getFullYear()}`,
      newCases: 0,
      doneCases: 0
    };
  });
  const statsByMonth = new Map(months.map(stat => [stat.key, stat]));
  const completedStatuses = new Set(["hoan thanh", "da duyet"]);
  let hasUsableDate = false;

  for (const record of records) {
    const createdDate = parseRecordDate(record.created_at ?? record.createdAt ?? record.intake_date);
    if (createdDate) {
      hasUsableDate = true;
      const key = `${createdDate.getFullYear()}-${createdDate.getMonth()}`;
      const month = statsByMonth.get(key);
      if (month) month.newCases += 1;
    }

    const status = normalizeCategory(record.status);
    const completedDate = parseRecordDate(
      record.completed_at ?? record.completedAt ?? record.resolved_at ?? record.closed_at ?? record.end_date
    );
    if (completedStatuses.has(status) && completedDate) {
      hasUsableDate = true;
      const key = `${completedDate.getFullYear()}-${completedDate.getMonth()}`;
      const month = statsByMonth.get(key);
      if (month) month.doneCases += 1;
    }
  }

  return hasUsableDate ? months.map(({ month, newCases, doneCases }) => ({ month, newCases, doneCases })) : [];
}

function parseAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.replace(/[^\d-]/g, "");
  if (!normalized || normalized === "-") return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function sumRecordedAmounts(records: CaseLike[], fields: Array<keyof CaseLike>): number | null {
  let total = 0;
  let hasAmount = false;

  for (const record of records) {
    const amount = fields.map(field => parseAmount(record[field])).find(value => value !== null);
    if (amount === undefined || amount === null) continue;
    total += amount;
    hasAmount = true;
  }

  return hasAmount ? total : null;
}

export function buildCaseFinancialSummary(records: CaseLike[]): CaseFinancialSummary {
  const billed = sumRecordedAmounts(records, ["revenue", "fee", "feeAmount", "value"]);
  const collected = sumRecordedAmounts(records, ["paidAmount", "collectedAmount", "paid"]);
  const outstanding = billed !== null && collected !== null ? Math.max(0, billed - collected) : null;
  const recoveryRate = billed !== null && billed > 0 && collected !== null ? (collected / billed) * 100 : null;

  return { billed, collected, outstanding, recoveryRate };
}

export function countPersonnelAssignedCases(
  records: AssignedCaseLike[],
  personnel: { name?: unknown; username?: unknown }
): number {
  const identifiers = new Set(
    [personnel.name, personnel.username]
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      .map(value => value.trim().toLocaleLowerCase())
  );
  if (identifiers.size === 0) return 0;

  return records.filter(record => {
    const assignments = [
      record.lawyer,
      record.mainAssignee,
      record.created_by,
      record.assigned_to,
      record.lawyerName
    ];
    return assignments.some(value =>
      typeof value === "string" && identifiers.has(value.trim().toLocaleLowerCase())
    );
  }).length;
}
