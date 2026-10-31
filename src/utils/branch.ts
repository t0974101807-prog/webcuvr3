export const CANONICAL_BRANCHES = [
  "Trụ sở chính TP. Hồ Chí Minh",
  "Chi nhánh Hà Nội",
  "Chi nhánh Đà Nẵng",
  "Chi nhánh Bình Dương",
  "Chi nhánh Đồng Nai",
  "Chi nhánh Cần Thơ",
  "Chi nhánh Vũng Tàu",
  "Chi nhánh Hải Phòng",
] as const;

export function normalizeBranchName(value?: string | null): string {
  const branch = String(value || "").trim();
  if (!branch) return "";

  const aliases: Record<string, string> = {
    "Hội sở": "Trụ sở chính TP. Hồ Chí Minh",
    "Hội sở Đà Nẵng": "Chi nhánh Đà Nẵng",
    "Đà Nẵng": "Chi nhánh Đà Nẵng",
    "Trụ sở chính": "Trụ sở chính TP. Hồ Chí Minh",
    "Trụ sở chính TP.HCM": "Trụ sở chính TP. Hồ Chí Minh",
    "Trụ sở chính TP. Hồ Chí Minh": "Trụ sở chính TP. Hồ Chí Minh",
    "TP.HCM": "Trụ sở chính TP. Hồ Chí Minh",
    "Hồ Chí Minh": "Trụ sở chính TP. Hồ Chí Minh",
    "Chi nhánh TP.HCM": "Trụ sở chính TP. Hồ Chí Minh",
    "Chi nhánh TP. Hồ Chí Minh": "Trụ sở chính TP. Hồ Chí Minh",
    "TP. Hồ Chí Minh": "Trụ sở chính TP. Hồ Chí Minh",
    "Hà Nội": "Chi nhánh Hà Nội",
    "Bình Dương": "Chi nhánh Bình Dương",
    "Đồng Nai": "Chi nhánh Đồng Nai",
    "Cần Thơ": "Chi nhánh Cần Thơ",
    "Vũng Tàu": "Chi nhánh Vũng Tàu",
    "Hải Phòng": "Chi nhánh Hải Phòng",
  };

  return aliases[branch] || branch;
}

export function normalizeRecordBranch<T extends { branch?: string | null }>(
  record: T,
): T {
  if (typeof record.branch !== "string") return record;
  const branch = normalizeBranchName(record.branch);
  return branch === record.branch ? record : Object.assign({}, record, { branch });
}
