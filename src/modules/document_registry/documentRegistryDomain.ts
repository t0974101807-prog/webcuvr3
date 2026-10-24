export type DocumentRegistryStatus = "DRAFT" | "REGISTERED" | "ISSUED" | "CANCELLED";

export type DocumentRegistryTypeSeed = {
  id: string;
  name: string;
  code: string;
  group: string;
};

export function sortDocumentTypesAlphabetically<T extends { name: string }>(types: T[]): T[] {
  return [...types].sort((left, right) =>
    left.name.localeCompare(right.name, "vi", { sensitivity: "base" }),
  );
}

export const DOCUMENT_REGISTRY_TYPE_SEEDS: DocumentRegistryTypeSeed[] = [
  { id: "legal-service-contract", name: "Hợp đồng dịch vụ pháp lý", code: "HDDVPL", group: "Hợp đồng" },
  { id: "power-of-attorney", name: "Hợp đồng ủy quyền", code: "HGUQ", group: "Hợp đồng" },
  { id: "introduction-letter", name: "Giấy giới thiệu", code: "GT", group: "Hành chính" },
  { id: "legal-advice-letter", name: "Thư tư vấn", code: "TTV", group: "Tư vấn" },
  { id: "statement-of-claim", name: "Đơn khởi kiện", code: "DKK", group: "Tố tụng" },
  { id: "outgoing-official-letter", name: "Công văn đi", code: "CVDI", group: "Hành chính" },
  { id: "incoming-official-letter", name: "Công văn đến", code: "CVDEN", group: "Hành chính" },
  { id: "submission", name: "Tờ trình", code: "TTR", group: "Hành chính" },
  { id: "decision", name: "Quyết định", code: "QD", group: "Hành chính" },
  { id: "notice", name: "Thông báo", code: "TB", group: "Hành chính" },
  { id: "employment-contract", name: "Hợp đồng lao động (HĐLĐ)", code: "HDLD", group: "Nhân sự" },
  { id: "social-insurance-document", name: "Hồ sơ và văn bản bảo hiểm xã hội (BHXH)", code: "BHXH", group: "Nhân sự" },
  { id: "charter", name: "Điều lệ", code: "DIEULE", group: "Nội bộ" },
  { id: "regulation", name: "Quy chế", code: "QUYCHE", group: "Nội bộ" },
  { id: "rules", name: "Quy định", code: "QUYDINH", group: "Nội bộ" },
  { id: "document-tracking-register", name: "Sổ theo dõi văn bản", code: "SOTHEODOI", group: "Nội bộ" },
  { id: "contract-liquidation", name: "Phiếu thanh lý hợp đồng", code: "PHIEUTL", group: "Hợp đồng" },
  { id: "invoice", name: "Hóa đơn", code: "HOADON", group: "Tài chính" },
  { id: "receipt", name: "Biên lai", code: "BIENLAI", group: "Tài chính" },
  { id: "legal-opinion", name: "Bản ý kiến", code: "BANYK", group: "Tư vấn" },
  { id: "legal-analysis", name: "Bản phân tích", code: "BPTICH", group: "Tư vấn" },
  { id: "legal-presentation", name: "Bản trình bày", code: "BTRINH", group: "Tố tụng" },
  { id: "legal-argument", name: "Bản tranh luận", code: "BTRANH", group: "Tố tụng" },
  { id: "legal-brief", name: "Bản luận cứ", code: "BLUAN", group: "Tố tụng" },
  { id: "request", name: "Đơn yêu cầu", code: "DYC", group: "Tố tụng" },
  { id: "appeal", name: "Đơn kháng cáo", code: "DKC", group: "Tố tụng" },
  { id: "recommendation", name: "Văn bản kiến nghị", code: "VKNGHI", group: "Tố tụng" },
  { id: "legal-warning-letter", name: "Thư cảnh cáo pháp lý", code: "TCPL", group: "Tư vấn" },
  { id: "memorandum", name: "Bản ghi nhớ", code: "BBGHI", group: "Nội bộ" },
  { id: "other-agreements", name: "Các thỏa thuận khác", code: "THOATHUAN", group: "Hợp đồng" },
  { id: "other-document", name: "Loại văn bản khác", code: "KHAC", group: "Khác" },
];

export function formatDocumentNumber(sequence: number, year: number, code: string): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new RangeError("STT phải là số nguyên dương.");
  if (!Number.isInteger(year) || year < 1900 || year > 9999) throw new RangeError("Năm đánh số không hợp lệ.");
  const normalizedCode = normalizeDocumentTypeCode(code);
  return `${String(sequence).padStart(4, "0")}/${year}/${normalizedCode}-ADL`;
}

export function getNumberingYear(date: Date): number {
  if (Number.isNaN(date.getTime())) throw new RangeError("Thời điểm đăng ký không hợp lệ.");
  const year = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
  }).formatToParts(date).find(part => part.type === "year")?.value;
  const parsedYear = Number(year);
  if (!Number.isInteger(parsedYear)) throw new RangeError("Không xác định được năm đánh số.");
  return parsedYear;
}

export function normalizeDocumentTypeCode(value: string): string {
  const code = String(value || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{2,16}$/.test(code)) {
    throw new Error("Mã viết tắt phải gồm 2–16 ký tự chữ Latin không dấu hoặc số.");
  }
  return code;
}
