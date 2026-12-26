export interface LegalDocumentPdfRecord {
  id: string;
  name: string;
  refNumber?: string;
  type?: string;
  dateStr: string;
  effectiveDateStr?: string;
  signer: string;
  agency?: string;
  summary?: string;
  content: string;
  status: string;
  category: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function formatDisplayDate(dateString: string): string {
  if (!dateString) return "---";
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [year, month, day] = dateString.split("-");
    return `${day}/${month}/${year}`;
  }
  return dateString;
}

function inferDocType(doc: LegalDocumentPdfRecord): string {
  if (doc.type) return doc.type;
  const name = doc.name.toLowerCase();
  if (name.includes("bộ luật")) return "Bộ luật";
  if (name.includes("luật số") || name.includes(" luật ") || name.startsWith("luật ")) return "Luật";
  if (name.includes("nghị quyết")) return "Nghị quyết";
  if (name.includes("nghị định")) return "Nghị định";
  if (name.includes("thông tư liên tịch")) return "Thông tư liên tịch";
  if (name.includes("thông tư")) return "Thông tư";
  if (name.includes("quyết định")) return "Quyết định";
  if (name.includes("chỉ thị")) return "Chỉ thị";
  if (name.includes("pháp lệnh")) return "Pháp lệnh";
  if (name.includes("công văn")) return "Công văn";
  return "Khác";
}

export function buildLegalDocumentListHtml(docs: LegalDocumentPdfRecord[], reporterName: string): string {
  const rows = docs.map((doc, index) => `
    <tr>
      <td style="border: 1px solid #cbd5e1; padding: 10px; text-align: center;">${index + 1}</td>
      <td style="border: 1px solid #cbd5e1; padding: 10px;"><b style="font-size: 13px;">${escapeHtml(doc.name)}</b>${doc.refNumber ? `<br/><span style="font-size: 11px; color: #475569;">Số hiệu: ${escapeHtml(doc.refNumber)}</span>` : ""}<br/><span style="font-size: 11px; font-weight: bold; color: ${doc.status === "Đang có hiệu lực" ? "#1e8e3e" : "#b45309"}">${escapeHtml(doc.status)}</span></td>
      <td style="border: 1px solid #cbd5e1; padding: 10px;">${escapeHtml(formatDisplayDate(doc.dateStr))}</td>
      <td style="border: 1px solid #cbd5e1; padding: 10px;">${escapeHtml(doc.agency || "Chính phủ")}</td>
      <td style="border: 1px solid #cbd5e1; padding: 10px;">${escapeHtml(doc.category || "-")}</td>
    </tr>`).join("");

  return `<div style="padding: 40px; font-family: 'Times New Roman', serif; width: 800px; background: white; color: black;"><div style="text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 20px; margin-bottom: 30px;"><h1 style="color: #1e3a8a; font-size: 28px; font-weight: bold; margin: 0; text-transform: uppercase;">CÔNG TY LUẬT ÁNH DƯƠNG</h1><p>Uy tín - Chuyên nghiệp - Hiệu quả</p></div><h2 style="text-align: center;">DANH MỤC TÓM TẮT VĂN BẢN PHÁP LUẬT</h2><table style="width: 100%; border-collapse: collapse; font-size: 12px;"><thead><tr><th>STT</th><th>Tên / Số hiệu Văn bản</th><th>Ngày BH</th><th>Cơ quan BH</th><th>Lĩnh vực</th></tr></thead><tbody>${rows}</tbody></table><div style="text-align: right; font-size: 14px; margin-top: 40px;"><p>Hà Nội, ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}</p><p><b>${escapeHtml(reporterName)}</b></p></div></div>`;
}

export function buildLegalDocumentSummaryHtml(doc: LegalDocumentPdfRecord, reporterName: string): string {
  const summary = doc.summary ? `<h3>Tóm tắt trích yếu nội dung chính</h3><div>${escapeHtml(doc.summary)}</div>` : "";
  return `<div style="padding: 40px; font-family: 'Times New Roman', serif; width: 800px; background: white; color: black;"><h1 style="text-align: center;">CÔNG TY LUẬT ÁNH DƯƠNG</h1><h2 style="text-align: center;">TRÍCH LỤC VÀ TÓM TẮT VĂN BẢN PHÁP LUẬT</h2><table style="width: 100%;"><tr><th>Tên văn bản</th><td>${escapeHtml(doc.name)}</td></tr><tr><th>Số ký hiệu</th><td>${escapeHtml(doc.refNumber || "")}</td></tr><tr><th>Loại văn bản</th><td>${escapeHtml(inferDocType(doc))}</td></tr><tr><th>Cơ quan ban hành</th><td>${escapeHtml(doc.agency || "Chính phủ")}</td></tr><tr><th>Người ký</th><td>${escapeHtml(doc.signer)}</td></tr><tr><th>Ngày ban hành</th><td>${escapeHtml(formatDisplayDate(doc.dateStr))}</td></tr><tr><th>Ngày có hiệu lực</th><td>${escapeHtml(formatDisplayDate(doc.effectiveDateStr || ""))}</td></tr><tr><th>Lĩnh vực</th><td>${escapeHtml(doc.category || "-")}</td></tr><tr><th>Trạng thái hiệu lực</th><td>${escapeHtml(doc.status)}</td></tr></table>${summary}<h3>Toàn văn nội dung</h3><div>${escapeHtml(doc.content || "Không có mô tả chi tiết.")}</div><div style="text-align: right; margin-top: 40px;"><p><b>${escapeHtml(reporterName)}</b></p></div></div>`;
}
