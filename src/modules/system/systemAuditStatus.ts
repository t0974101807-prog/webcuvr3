export type SystemAuditStatus = "Đã chặn" | "Thất bại" | "Thành công" | "Chưa xác định";

export function getSystemAuditStatus(actionValue: unknown, resultValue: unknown): SystemAuditStatus {
  const action = typeof actionValue === "string" ? actionValue.toLowerCase() : "";
  const result = typeof resultValue === "string" ? resultValue.toUpperCase() : "";

  if (action.includes("chặn") || action.includes("từ chối")) return "Đã chặn";
  if (result === "FAILURE" || action.includes("thất bại") || action.includes("sai")) return "Thất bại";
  if (result === "SUCCESS" || action.includes("thành công")) return "Thành công";
  return "Chưa xác định";
}
