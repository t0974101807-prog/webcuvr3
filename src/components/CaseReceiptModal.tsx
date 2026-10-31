import { useRef, useState } from "react";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { Plus, Printer, X } from "lucide-react";
import DateInput from "./DateInput";
import {
  restoreCaseReceiptDraft,
  type CaseReceiptDocument,
  type CaseReceiptDraft,
} from "../utils/caseReceipt";

function displayDate(value: string): string {
  if (!value) return "........................";
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function fileName(value: string): string {
  return value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "ho-so";
}

export default function CaseReceiptModal({
  record,
  user,
  onSaveReceipt,
  onClose,
}: {
  record: Record<string, unknown>;
  user?: Record<string, unknown> | null;
  onSaveReceipt: (draft: CaseReceiptDraft, file: File) => Promise<string>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<CaseReceiptDraft>(() => restoreCaseReceiptDraft(record, user));
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedReceiptUrl, setSavedReceiptUrl] = useState(() => {
    const caseReceipt = record.caseReceipt && typeof record.caseReceipt === "object"
      ? record.caseReceipt as Record<string, unknown>
      : {};
    const file = caseReceipt.file && typeof caseReceipt.file === "object"
      ? caseReceipt.file as Record<string, unknown>
      : {};
    return typeof file.url === "string" ? file.url : "";
  });
  const pageRef = useRef<HTMLDivElement>(null);

  const updateDraft = <K extends keyof CaseReceiptDraft>(key: K, value: CaseReceiptDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const updateDocument = (index: number, key: keyof CaseReceiptDocument, value: string) => {
    setDraft((current) => ({
      ...current,
      documents: current.documents.map((document, itemIndex) =>
        itemIndex === index ? { ...document, [key]: value } : document,
      ),
    }));
  };

  const createPdf = async (): Promise<Blob> => {
    if (!pageRef.current) throw new Error("Không tìm thấy nội dung biên nhận để tạo PDF.");
    await document.fonts.ready;
    const canvas = await html2canvas(pageRef.current, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
    });
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const pageHeight = Math.floor(canvas.width * 297 / 210);
    const pageCount = Math.ceil(canvas.height / pageHeight);
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
      const sourceY = pageIndex * pageHeight;
      const sliceHeight = Math.min(pageHeight, canvas.height - sourceY);
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight;
      const context = pageCanvas.getContext("2d");
      if (!context) throw new Error("Không thể chuẩn bị trang PDF biên nhận.");
      context.drawImage(canvas, 0, sourceY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(
        pageCanvas.toDataURL("image/png"),
        "PNG",
        0,
        0,
        210,
        sliceHeight * 210 / canvas.width,
        undefined,
        "FAST",
      );
    }
    return pdf.output("blob");
  };

  const pdfFileName = () =>
    `bien-nhan-ho-so-${fileName(draft.caseCode)}-${draft.receivedDate || "draft"}.pdf`;

  const exportPdf = async () => {
    if (exporting || saving) return;
    setExporting(true);
    setError("");
    try {
      const blob = await createPdf();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = pdfFileName();
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (exportError) {
      console.error("Unable to export case receipt PDF:", exportError);
      setError(exportError instanceof Error ? exportError.message : "Không thể tạo PDF biên nhận.");
    } finally {
      setExporting(false);
    }
  };

  const saveReceipt = async () => {
    if (saving || exporting) return;
    setSaving(true);
    setError("");
    try {
      const blob = await createPdf();
      const file = new File([blob], pdfFileName(), { type: "application/pdf" });
      setSavedReceiptUrl(await onSaveReceipt(draft, file));
    } catch (exportError) {
      console.error("Unable to save case receipt:", exportError);
      setError(exportError instanceof Error ? exportError.message : "Không thể lưu biên nhận vào hồ sơ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="case-receipt-modal fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print {
          body * { visibility: hidden !important; }
          .case-receipt-page, .case-receipt-page * { visibility: visible !important; }
          .case-receipt-modal { position: static !important; display: block !important; padding: 0 !important; background: #fff !important; }
          .case-receipt-modal > div { display: block !important; width: 100% !important; max-height: none !important; overflow: visible !important; border-radius: 0 !important; box-shadow: none !important; }
          .case-receipt-editor, .case-receipt-actions, .case-receipt-error { display: none !important; }
          .case-receipt-preview { display: block !important; min-height: 0 !important; overflow: visible !important; padding: 0 !important; background: #fff !important; }
          .case-receipt-page { position: static !important; width: 210mm !important; height: auto !important; min-height: 297mm !important; margin: 0 auto !important; overflow: visible !important; border: 0 !important; box-shadow: none !important; }
        }
      `}</style>
      <div className="flex max-h-full w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="case-receipt-actions flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Biên nhận hồ sơ · bản giao khách hàng</h2>
            <p className="mt-0.5 text-sm text-slate-500">Kiểm tra thông tin, chỉnh thời gian và danh mục giấy tờ trước khi xuất PDF A4 hoặc in.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Đóng biên nhận">
            <X size={20} />
          </button>
        </div>
        {savedReceiptUrl && (
          <p className="case-receipt-actions border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-sm text-emerald-800">
            Biên nhận đã lưu trong hồ sơ. <a href={savedReceiptUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Mở PDF đã lưu</a>
          </p>
        )}

        <div className="grid min-h-0 flex-1 gap-4 overflow-auto bg-slate-100 p-4 xl:grid-cols-[340px_minmax(0,1fr)]">
          <div className="case-receipt-editor space-y-4">
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="font-bold text-slate-800">Thông tin tiếp nhận</h3>
              <label className="block text-sm font-medium text-slate-700">
                Ngày nhận hồ sơ
                <DateInput value={draft.receivedDate} onChange={(event) => updateDraft("receivedDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Giờ nhận hồ sơ
                <input type="time" value={draft.receivedTime} onChange={(event) => updateDraft("receivedTime", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Người tiếp nhận
                <input value={draft.receivedBy} onChange={(event) => updateDraft("receivedBy", event.target.value)} maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
            </section>

            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-800">Giấy tờ khách hàng giao</h3>
                <button
                  type="button"
                  onClick={() => setDraft((current) => current.documents.length >= 10
                    ? current
                    : { ...current, documents: [...current.documents, { name: "", type: "", quantity: "1" }] })}
                  disabled={draft.documents.length >= 10}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2 py-1 text-xs font-semibold text-indigo-700 disabled:opacity-40"
                >
                  <Plus size={14} /> Thêm dòng
                </button>
              </div>
              {draft.documents.map((document, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_72px_32px] gap-2 border-t border-slate-100 pt-3">
                  <input aria-label={`Tên giấy tờ ${index + 1}`} placeholder="Tên giấy tờ" value={document.name} maxLength={100} onChange={(event) => updateDocument(index, "name", event.target.value)} className="rounded-lg border border-slate-300 p-2 text-sm" />
                  <input aria-label={`Số lượng giấy tờ ${index + 1}`} type="number" min="0" max="999" value={document.quantity} onChange={(event) => updateDocument(index, "quantity", event.target.value)} className="rounded-lg border border-slate-300 p-2 text-sm" />
                  <button type="button" aria-label={`Xóa giấy tờ ${index + 1}`} onClick={() => setDraft((current) => ({ ...current, documents: current.documents.filter((_, itemIndex) => itemIndex !== index) }))} className="rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700">
                    <X size={16} />
                  </button>
                  <input aria-label={`Loại giấy tờ ${index + 1}`} placeholder="Loại / bản gốc, bản sao" value={document.type} maxLength={60} onChange={(event) => updateDocument(index, "type", event.target.value)} className="col-span-3 rounded-lg border border-slate-300 p-2 text-sm" />
                </div>
              ))}
            </section>

            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="font-bold text-slate-800">Thời gian trả kết quả linh hoạt</h3>
              <label className="block text-sm font-medium text-slate-700">
                Ngày hẹn trả (không bắt buộc)
                <DateInput value={draft.expectedReturnDate} onChange={(event) => updateDraft("expectedReturnDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Giờ hẹn trả (không bắt buộc)
                <input type="time" value={draft.expectedReturnTime} onChange={(event) => updateDraft("expectedReturnTime", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Ghi chú
                <textarea value={draft.notes} maxLength={500} onChange={(event) => updateDraft("notes", event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
              </label>
            </section>
          </div>

          <div className="case-receipt-preview min-w-0 overflow-auto rounded-xl bg-slate-300 p-3 sm:p-6">
            <article ref={pageRef} className="case-receipt-page mx-auto min-h-[297mm] w-[210mm] overflow-visible border border-slate-200 bg-white px-[16mm] py-[13mm] text-[11px] leading-[1.45] text-slate-900 shadow-xl">
              <div className="grid grid-cols-2 gap-4 text-center text-[10px] font-semibold uppercase">
                <div>
                  <p>CÔNG TY LUẬT TNHH ÁNH DƯƠNG</p>
                  <p className="mt-1 text-[9px] font-normal normal-case">Tư vấn pháp lý · Đại diện · Tranh tụng</p>
                </div>
                <div>
                  <p>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                  <p className="mt-1 text-[9px] font-normal normal-case">Độc lập - Tự do - Hạnh phúc</p>
                  <p className="mx-auto mt-1 w-32 border-t border-slate-700" />
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between border-y border-slate-300 py-2">
                <p><strong>Mã hồ sơ:</strong> {draft.caseCode || "Chưa có mã hồ sơ"}</p>
                <p><strong>Ngày lập:</strong> {displayDate(draft.receivedDate)}</p>
              </div>

              <h1 className="mt-6 text-center text-[17px] font-bold uppercase tracking-wide">BIÊN NHẬN HỒ SƠ</h1>
              <p className="mt-1 text-center text-[10px] italic">Bản giao khách hàng · 01 bản</p>
              <p className="mt-5">Công ty Luật TNHH Ánh Dương xác nhận đã tiếp nhận hồ sơ/tài liệu của khách hàng:</p>

              <table className="mt-3 w-full border-collapse">
                <tbody>
                  <tr className="border border-slate-400">
                    <th className="w-[27%] border border-slate-400 px-2 py-1.5 text-left">Khách hàng</th>
                    <td className="border border-slate-400 px-2 py-1.5">{draft.clientName || "........................................................"}</td>
                  </tr>
                  <tr className="border border-slate-400">
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Điện thoại / địa chỉ</th>
                    <td className="border border-slate-400 px-2 py-1.5">{[draft.clientPhone, draft.clientAddress].filter(Boolean).join(" · ") || "........................................................"}</td>
                  </tr>
                  <tr className="border border-slate-400">
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Lĩnh vực</th>
                    <td className="border border-slate-400 px-2 py-1.5">{draft.category || "........................................................"}</td>
                  </tr>
                  <tr className="border border-slate-400">
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Tên vụ việc</th>
                    <td className="border border-slate-400 px-2 py-1.5">{draft.caseTitle || "........................................................"}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mt-4"><strong>Nội dung/phạm vi công việc theo hồ sơ:</strong></p>
              <p className="mt-1 min-h-[34px] whitespace-pre-wrap break-words">{draft.caseContent || "........................................................................................................................"}</p>

              <p className="mt-3 font-bold">Danh mục giấy tờ, tài liệu tiếp nhận:</p>
              <table className="mt-1 w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="w-[9%] border border-slate-500 px-2 py-1.5 text-center">STT</th>
                    <th className="border border-slate-500 px-2 py-1.5 text-left">Tên giấy tờ</th>
                    <th className="w-[27%] border border-slate-500 px-2 py-1.5 text-left">Loại giấy tờ</th>
                    <th className="w-[14%] border border-slate-500 px-2 py-1.5 text-center">Số lượng</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.documents.map((document, index) => (
                    <tr key={index}>
                      <td className="border border-slate-500 px-2 py-1.5 text-center">{index + 1}</td>
                      <td className="border border-slate-500 px-2 py-1.5 break-words">{document.name || " "}</td>
                      <td className="border border-slate-500 px-2 py-1.5 break-words">{document.type || " "}</td>
                      <td className="border border-slate-500 px-2 py-1.5 text-center">{document.quantity || "0"}</td>
                    </tr>
                  ))}
                  {draft.documents.length === 0 && (
                    <tr><td colSpan={4} className="border border-slate-500 px-2 py-3 text-center italic">Không tiếp nhận tài liệu bản giấy</td></tr>
                  )}
                </tbody>
              </table>

              <div className="mt-4 space-y-1">
                <p><strong>Thời điểm tiếp nhận:</strong> {displayDate(draft.receivedDate)}{draft.receivedTime ? `, ${draft.receivedTime}` : ""}</p>
                <p><strong>Hẹn trả kết quả:</strong> {draft.expectedReturnDate ? `${displayDate(draft.expectedReturnDate)}${draft.expectedReturnTime ? `, ${draft.expectedReturnTime}` : ""}` : "Thời gian sẽ được thông báo/thỏa thuận sau."}</p>
                {draft.notes && <p className="whitespace-pre-wrap break-words"><strong>Ghi chú:</strong> {draft.notes}</p>}
              </div>

              <p className="mt-4 text-[10px] italic">Biên nhận xác nhận việc giao nhận tài liệu nêu trên, không thay thế hợp đồng dịch vụ pháp lý đã ký giữa các bên.</p>

              <div className="mt-7 grid grid-cols-2 gap-8 text-center">
                <div>
                  <p className="font-bold uppercase">Khách hàng</p>
                  <p className="text-[9px] italic">(Ký, ghi rõ họ tên)</p>
                  <div className="h-[23mm]" />
                  <p className="font-semibold">{draft.clientName || "................................"}</p>
                </div>
                <div>
                  <p className="font-bold uppercase">Người tiếp nhận hồ sơ</p>
                  <p className="text-[9px] italic">(Ký, ghi rõ họ tên)</p>
                  <div className="h-[23mm]" />
                  <p className="font-semibold">{draft.receivedBy || "................................"}</p>
                </div>
              </div>

              <footer className="mt-5 border-t border-slate-300 pt-2 text-center text-[9px] text-slate-600">
                Công ty Luật TNHH Ánh Dương · Hotline 1900 3330 · anhduonglaw.vn
              </footer>
            </article>
          </div>
        </div>

        {error && <p className="case-receipt-error mx-4 mb-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        <div className="case-receipt-actions flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Đóng</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Printer size={16} /> In 01 bản giao khách hàng
          </button>
          <button type="button" onClick={() => void saveReceipt()} disabled={saving || exporting} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
            {saving ? "Đang lưu biên nhận…" : "Lưu biên nhận vào hồ sơ"}
          </button>
          <button type="button" onClick={() => void exportPdf()} disabled={exporting || saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50">
            {exporting ? "Đang tạo PDF…" : "Xuất PDF A4"}
          </button>
        </div>
      </div>
    </div>
  );
}
