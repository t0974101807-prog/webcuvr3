import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { escapePayslipHtml, getPayslipLines, type PayrollPayslipRecord } from "./payslipData";

function renderPayslip(payroll: PayrollPayslipRecord, language: "vi" | "en"): string {
  const title = language === "vi" ? "PHIẾU LƯƠNG" : "PAYSLIP";
  const period = `${String(payroll.month || "").padStart(2, "0")}/${payroll.year || ""}`;
  const name = payroll.user_name || (language === "vi" ? "Nhân sự" : "Employee");
  const employeeCode = payroll.staff_code || `NV${String(payroll.user_id || "").padStart(3, "0")}`;
  const rows = getPayslipLines(payroll, language).map((line) => `
    <tr class="${line.kind || ""}">
      <td>${escapePayslipHtml(line.label)}</td>
      <td>${escapePayslipHtml(line.value)}</td>
    </tr>
  `).join("");

  return `
    <main style="width:794px;height:1123px;box-sizing:border-box;padding:58px 62px;background:#fff;color:#172033;font-family:Arial,'DejaVu Sans',sans-serif">
      <header style="border-bottom:3px solid #1d4ed8;padding-bottom:24px;margin-bottom:28px">
        <div style="font-size:13px;color:#64748b;font-weight:700;letter-spacing:2px">ÁNH DƯƠNG LAW FIRM</div>
        <h1 style="font-size:30px;margin:14px 0 6px;color:#0f172a">${title}</h1>
        <div style="font-size:16px;color:#475569">${language === "vi" ? "Kỳ lương" : "Pay period"}: ${escapePayslipHtml(period)}</div>
      </header>
      <section style="display:grid;grid-template-columns:1fr 1fr;gap:12px 24px;padding:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:28px;font-size:14px">
        <div><span style="color:#64748b">${language === "vi" ? "Nhân sự" : "Employee"}:</span> <strong>${escapePayslipHtml(name)}</strong></div>
        <div><span style="color:#64748b">${language === "vi" ? "Mã nhân viên" : "Employee code"}:</span> <strong>${escapePayslipHtml(employeeCode)}</strong></div>
        <div><span style="color:#64748b">${language === "vi" ? "Chức vụ" : "Title"}:</span> <strong>${escapePayslipHtml(payroll.title || "—")}</strong></div>
        <div><span style="color:#64748b">${language === "vi" ? "Chi nhánh" : "Branch"}:</span> <strong>${escapePayslipHtml(payroll.branch || "—")}</strong></div>
        <div><span style="color:#64748b">${language === "vi" ? "Ngày công" : "Working days"}:</span> <strong>${escapePayslipHtml(payroll.working_days ?? 0)}</strong></div>
      </section>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <thead><tr style="background:#eff6ff;color:#1e3a8a">
          <th style="padding:13px 12px;text-align:left;border-bottom:1px solid #bfdbfe">${language === "vi" ? "Khoản mục" : "Description"}</th>
          <th style="padding:13px 12px;text-align:right;border-bottom:1px solid #bfdbfe">${language === "vi" ? "Số tiền" : "Amount"}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <footer style="margin-top:42px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-size:11px">
        ${language === "vi"
          ? "Phiếu lương được tạo từ số liệu đã lưu trong hệ thống; không phải tư vấn thuế."
          : "Generated from the payroll values saved in the system; not tax advice."}
      </footer>
    </main>
    <style>
      tr td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
      tr td:last-child { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
      tr.deduction td:last-child { color: #be123c; }
      tr.total { background: #f8fafc; font-weight: 700; }
      tr.total:last-child { color: #1d4ed8; font-size: 16px; }
    </style>
  `;
}

export async function createPayslipPdfBlob(
  payrolls: PayrollPayslipRecord[],
  language: "vi" | "en",
): Promise<Blob> {
  const savedPayrolls = payrolls.filter((payroll) => !payroll.is_virtual);
  if (!savedPayrolls.length) throw new Error("No saved payroll records are available for PDF export.");

  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (const [index, payroll] of savedPayrolls.entries()) {
    const container = document.createElement("div");
    container.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;z-index:-1;background:#fff";
    container.innerHTML = renderPayslip(payroll, language);
    document.body.appendChild(container);

    try {
      await document.fonts?.ready;
      const canvas = await html2canvas(container.firstElementChild as HTMLElement, {
        scale: 1.5,
        backgroundColor: "#ffffff",
        logging: false,
      });
      if (index > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, pageWidth, pageHeight);
      canvas.width = 0;
      canvas.height = 0;
    } finally {
      container.remove();
    }
  }

  return pdf.output("blob");
}

export function downloadPayslipPdf(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
