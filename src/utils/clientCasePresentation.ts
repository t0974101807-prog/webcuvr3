type ClientCaseRecord = {
  caseName?: unknown;
  title?: unknown;
  name?: unknown;
  systemId?: unknown;
  id?: unknown;
  content?: unknown;
  background?: unknown;
  caseDescription?: unknown;
  generalNote?: unknown;
} | null | undefined;

export function getClientCaseTitle(record: ClientCaseRecord): string {
  for (const value of [record?.caseName, record?.title, record?.name, record?.systemId, record?.id]) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }

  return "Hồ sơ Tư vấn";
}

export function getClientCaseSummary(record: ClientCaseRecord): string {
  for (const value of [record?.content, record?.background, record?.caseDescription]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }

  return "Đang trong quá trình thu thập tài liệu và nghiên cứu pháp lý. Vui lòng liên hệ nếu có thông tin bổ sung.";
}
