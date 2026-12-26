import { normalizeBranchName } from "../../utils/branch";

const DOMAIN_KEYS = [
  "LITIGATION",
  "ADVISORY",
  "REPRESENTATION",
  "CORPORATE_INTERNAL",
  "ARBITRATION_MEDIATION",
] as const;

export type LookerDomainKey = typeof DOMAIN_KEYS[number];

export interface LookerDomainStats {
  total: number;
  active: number;
  closed: number;
}

export interface LookerRecord {
  branch?: unknown;
  category?: unknown;
  practice_area?: unknown;
  status?: unknown;
  revenue?: unknown;
  fee?: unknown;
  feeAmount?: unknown;
}

function resolveDomain(record: LookerRecord): LookerDomainKey {
  const area = String(record.category || record.practice_area || "");
  if (/Hình sự|Dân sự|Hành chính|Hôn nhân|Thừa kế|Lao động/.test(area)) return "LITIGATION";
  if (/Tư vấn|Tư văn/.test(area)) return "ADVISORY";
  if (/Đại diện/.test(area)) return "REPRESENTATION";
  if (/Pháp chế|Nội bộ/.test(area)) return "CORPORATE_INTERNAL";
  if (/Trọng tài|Hòa giải/.test(area)) return "ARBITRATION_MEDIATION";
  return "LITIGATION";
}

export function buildLookerSyncPayload(records: LookerRecord[], branchNames: string[], updatedAt: string) {
  const domainStats: Record<LookerDomainKey, LookerDomainStats> = {
    LITIGATION: { total: 0, active: 0, closed: 0 },
    ADVISORY: { total: 0, active: 0, closed: 0 },
    REPRESENTATION: { total: 0, active: 0, closed: 0 },
    CORPORATE_INTERNAL: { total: 0, active: 0, closed: 0 },
    ARBITRATION_MEDIATION: { total: 0, active: 0, closed: 0 },
  };
  const branchStats: Record<string, { totalCases: number; revenue: number; active: number; closed: number }> = {};

  for (const branchName of branchNames) {
    const canonicalBranch = normalizeBranchName(branchName) || "Chưa phân chi nhánh";
    branchStats[canonicalBranch] = { totalCases: 0, revenue: 0, active: 0, closed: 0 };
  }

  for (const record of records) {
    const domain = resolveDomain(record);
    const status = String(record.status || "Active").toLowerCase();
    if (["active", "đang xử lý", "đang giải quyết"].includes(status)) domainStats[domain].active++;
    if (["closed", "đã đóng", "lưu trữ", "hoàn thành"].includes(status)) domainStats[domain].closed++;
    domainStats[domain].total++;

    const branchName = normalizeBranchName(typeof record.branch === "string" ? record.branch : null) || "Chưa phân chi nhánh";
    branchStats[branchName] ??= { totalCases: 0, revenue: 0, active: 0, closed: 0 };
    branchStats[branchName].totalCases++;
    branchStats[branchName].revenue += Number(record.revenue || record.fee || record.feeAmount || 0);
    if (["active", "đang xử lý", "đang giải quyết"].includes(status)) branchStats[branchName].active++;
    if (["closed", "đã đóng", "lưu trữ", "hoàn thành"].includes(status)) branchStats[branchName].closed++;
  }

  return Object.keys(branchStats).map((branchName, index) => {
    const branch = branchStats[branchName];
    const domainKey = DOMAIN_KEYS[index % DOMAIN_KEYS.length];
    const domain = domainStats[domainKey];
    return {
      id: index + 1,
      "Chi Nhánh": branchName,
      "Tổng Số Hồ Sơ": branch.totalCases,
      "Doanh Thu (Tr VNĐ)": Math.round((branch.revenue / 1_000_000) * 100) / 100,
      "Lĩnh Vực Pháp Lý": domainKey,
      "Vụ Việc Đang Xử Lý": branch.active,
      "Vụ Việc Đã Đóng": branch.closed,
      "Thời Gian Cập Nhật": updatedAt,
    };
  });
}
