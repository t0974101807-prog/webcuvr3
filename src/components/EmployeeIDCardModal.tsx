import React, { useEffect, useRef, useState } from "react";
import DateInput from "./DateInput";
import { Download, FileImage, FileText, Pencil, Printer, Save, X } from "lucide-react";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { useBrandIdentity } from "../hooks/useBrandIdentity";
import { fetchApi } from "../utils/api";
import { buildEmployeeCardUpdatePayload, type EmployeeCardProfileFields } from "../utils/employeeCardProfile";
import { canvasToCmykPrintPdf } from "../utils/printReadyCardPdf";
import { captureCanvas as html2canvasRgbSafe } from "../utils/captureCanvas";

export interface EmployeeCardUser extends EmployeeCardProfileFields {
  id: number;
  username: string;
  role?: string;
}

interface EmployeeIDCardModalProps {
  user: EmployeeCardUser;
  onClose: () => void;
  onSaved?: (updatedUser: EmployeeCardUser) => void;
}

const CARD_WIDTH_MM = 85.6;
const CARD_HEIGHT_MM = 53.98;
type CardOrientation = "landscape" | "portrait";

function safeFilename(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "nhan-vien";
}

function formatDate(value?: string) {
  if (!value) return "Chưa cập nhật";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
}

function escapeVCardValue(value?: string) {
  return (value || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

export default function EmployeeIDCardModal({ user, onClose, onSaved }: EmployeeIDCardModalProps) {
  const { brandIdentity } = useBrandIdentity();
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<EmployeeCardUser>(() => ({ ...user }));
  const [orientation, setOrientation] = useState<CardOrientation>("landscape");
  const [exporting, setExporting] = useState<"front" | "back" | "pdf" | "cmyk" | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const staffCode = draft.staff_code || `NV${String(draft.id).padStart(4, "0")}`;
  const displayTitle = draft.title || draft.role || "Nhân viên";
  const practiceAreas = (draft.practice_areas || "")
    .split(",")
    .map(area => area.trim().replace(/[_-]+/g, " "))
    .filter(Boolean)
    .join(" · ") || "Chưa cập nhật";
  const filename = safeFilename(`${staffCode}-${draft.name || draft.username}`);
  const cardWidthMm = orientation === "landscape" ? CARD_WIDTH_MM : CARD_HEIGHT_MM;
  const cardHeightMm = orientation === "landscape" ? CARD_HEIGHT_MM : CARD_WIDTH_MM;
  const faceSizeClass = orientation === "landscape" ? "h-[214px] w-[340px]" : "h-[340px] w-[214px]";

  const updateDraft = (field: keyof EmployeeCardUser, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    setSaveStatus(null);
  };

  const saveInformation = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const response = await fetchApi(`/api/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildEmployeeCardUpdatePayload(draft))
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) {
        throw new Error(result.message || result.error || "Không thể lưu thông tin nhân viên.");
      }
      onSaved?.(draft);
      setSaveStatus({ type: "success", message: "Đã lưu thông tin hồ sơ nhân viên." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể lưu thông tin nhân viên.";
      setSaveStatus({ type: "error", message });
      console.error("[EmployeeIDCardModal] Failed to save employee card information:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const uploadAvatar = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Vui lòng chọn tệp ảnh hợp lệ.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Ảnh không được vượt quá 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") updateDraft("avatar", reader.result);
    };
    reader.onerror = () => alert("Không thể đọc tệp ảnh đã chọn.");
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    let cancelled = false;
    const vCard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${escapeVCardValue(draft.name || draft.username)}`,
        `ORG:${escapeVCardValue(brandIdentity.companyName)}`,
      `TITLE:${escapeVCardValue(displayTitle)}`,
      `TEL;TYPE=WORK,VOICE:${escapeVCardValue(draft.phone)}`,
      `EMAIL;TYPE=WORK:${escapeVCardValue(draft.email)}`,
      `NOTE:${escapeVCardValue(`Mã nhân viên ${staffCode}`)}`,
      "END:VCARD"
    ].join("\r\n");

    QRCode.toDataURL(vCard, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: brandIdentity.primaryColor, light: "#FFFFFF" }
    }).then(image => {
      if (!cancelled) setQrImage(image);
    }).catch(() => {
      if (!cancelled) setQrImage("");
    });

    return () => { cancelled = true; };
  }, [brandIdentity.companyName, brandIdentity.primaryColor, displayTitle, draft.email, draft.name, draft.phone, draft.username, staffCode]);

  const captureCanvas = async (element: HTMLDivElement | null) => {
    if (!element) throw new Error("Không tìm thấy mặt thẻ để xuất.");
    return html2canvasRgbSafe(element, { scale: 3, useCORS: true, backgroundColor: "#ffffff" });
  };

  const capture = async (element: HTMLDivElement | null) => {
    const canvas = await captureCanvas(element);
    return canvas.toDataURL("image/png");
  };

  const downloadCmykPdf = async () => {
    setExporting("cmyk");
    try {
      const [front, back] = await Promise.all([captureCanvas(frontRef.current), captureCanvas(backRef.current)]);
      const pdf = canvasToCmykPrintPdf([front, back], cardWidthMm, cardHeightMm);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf);
      link.download = `${filename}-the-nhan-vien-CR80-CMYK.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo PDF CMYK.");
    } finally {
      setExporting(null);
    }
  };

  const downloadPng = async (side: "front" | "back") => {
    setExporting(side);
    try {
      const image = await capture(side === "front" ? frontRef.current : backRef.current);
      const link = document.createElement("a");
      link.href = image;
      link.download = `${filename}-${side === "front" ? "mat-truoc" : "mat-sau"}.png`;
      link.click();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo ảnh thẻ.");
    } finally {
      setExporting(null);
    }
  };

  const downloadPdf = async () => {
    setExporting("pdf");
    try {
      const [frontImage, backImage] = await Promise.all([capture(frontRef.current), capture(backRef.current)]);
      const pdf = new jsPDF({ orientation, unit: "mm", format: [cardWidthMm, cardHeightMm] });
      pdf.addImage(frontImage, "PNG", 0, 0, cardWidthMm, cardHeightMm);
      pdf.addPage([cardWidthMm, cardHeightMm], orientation);
      pdf.addImage(backImage, "PNG", 0, 0, cardWidthMm, cardHeightMm);
      pdf.save(`${filename}-the-nhan-vien-cr80.pdf`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo file PDF.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="employee-id-overlay fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 md:p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <style>{`
        @media print {
          @page { size: ${cardWidthMm}mm ${cardHeightMm}mm; margin: 0; }
          html, body { width: ${cardWidthMm}mm !important; height: ${cardHeightMm}mm !important; margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden !important; }
          .employee-id-overlay { position: static !important; display: block !important; inset: auto !important; padding: 0 !important; background: transparent !important; }
          .employee-id-dialog { display: block !important; width: auto !important; max-width: none !important; max-height: none !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; }
          .employee-id-header, .employee-id-actions, .employee-id-editor, .employee-id-orientation { display: none !important; }
          .employee-id-content { display: block !important; overflow: visible !important; }
          .employee-id-card-preview { display: block !important; position: fixed !important; inset: 0 !important; width: ${cardWidthMm}mm !important; gap: 0 !important; padding: 0 !important; background: white !important; visibility: visible !important; }
          .employee-id-card-face, .employee-id-card-face * { visibility: visible !important; }
          .employee-id-card-face { width: ${cardWidthMm}mm !important; height: ${cardHeightMm}mm !important; min-height: ${cardHeightMm}mm !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .employee-id-card-face:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
      <section className="employee-id-dialog flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="employee-id-title">
        <header className="employee-id-header flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="employee-id-title" className="text-lg font-bold text-slate-900">Thẻ nhân viên</h2>
            <p className="mt-1 text-xs text-slate-500">Khổ CR80 · 85,6 × 53,98 mm · PDF 2 mặt, PNG từng mặt</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Đóng thẻ nhân viên" title="Đóng">
            <X size={19} />
          </button>
        </header>

        <div className="employee-id-content min-h-0 flex-1 overflow-y-auto">
          <details className="employee-id-editor border-b border-slate-200 bg-white px-5 py-3" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800">
              <Pencil size={15} /> Chỉnh sửa thông tin file xuất
              <span className="ml-auto text-xs font-normal text-slate-500">Có thể lưu các thay đổi vào hồ sơ nhân viên</span>
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-slate-600">Họ và tên
                <input value={draft.name || ""} onChange={event => updateDraft("name", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Mã nhân viên
                <input value={draft.staff_code || ""} onChange={event => updateDraft("staff_code", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Chức danh
                <input value={draft.title || ""} onChange={event => updateDraft("title", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Chi nhánh
                <input value={draft.branch || ""} onChange={event => updateDraft("branch", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Điện thoại
                <input value={draft.phone || ""} onChange={event => updateDraft("phone", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Email công việc
                <input type="email" value={draft.email || ""} onChange={event => updateDraft("email", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Ngày vào làm
                <DateInput value={draft.start_date?.slice(0, 10) || ""} onChange={event => updateDraft("start_date", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Phòng ban / lĩnh vực
                <input value={draft.practice_areas || ""} onChange={event => updateDraft("practice_areas", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Ảnh đại diện (URL)
                <input type="url" value={draft.avatar?.startsWith("data:") ? "" : draft.avatar || ""} onChange={event => updateDraft("avatar", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Tải ảnh lên
                <input type="file" accept="image/*" onChange={event => uploadAvatar(event.target.files?.[0])} className="mt-1 block w-full text-xs font-normal text-slate-700" />
              </label>
            </div>
          </details>

          <div className="employee-id-orientation flex items-center justify-center gap-1 border-b border-slate-200 bg-slate-50 py-2" role="group" aria-label="Hướng thẻ nhân viên">
            <button type="button" aria-pressed={orientation === "landscape"} onClick={() => setOrientation("landscape")} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${orientation === "landscape" ? "bg-[var(--color-primary)] text-white" : "text-slate-600 hover:bg-slate-200"}`}>Ngang</button>
            <button type="button" aria-pressed={orientation === "portrait"} onClick={() => setOrientation("portrait")} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${orientation === "portrait" ? "bg-[var(--color-primary)] text-white" : "text-slate-600 hover:bg-slate-200"}`}>Dọc</button>
          </div>

          <div className="employee-id-card-preview grid gap-4 overflow-y-auto bg-slate-100 p-4 md:grid-cols-2 md:p-6">
          <div
            ref={frontRef}
            className={`employee-id-card-face relative mx-auto flex max-w-full flex-col overflow-hidden rounded-xl border border-white/15 p-4 text-white shadow-lg ${faceSizeClass}`}
            style={{ background: `linear-gradient(125deg, ${brandIdentity.primaryColor}, ${brandIdentity.darkColor})` }}
          >
            <div className="absolute -right-10 -top-20 h-48 w-48 rounded-full border border-white/10" />
            <div className="absolute bottom-0 right-0 h-1.5 w-full bg-[#c49a45]" />
            <div className="relative flex items-center justify-between border-b border-white/15 pb-2">
              <div className="flex items-center gap-2">
                {brandIdentity.logoUrl && <img src={brandIdentity.logoUrl} alt="Logo thương hiệu" crossOrigin="anonymous" className="h-8 w-8 rounded-md object-contain" />}
                <div>
                  <p className="text-[10px] font-black leading-3 tracking-wide">{brandIdentity.companyName}</p>
                  <p className="mt-0.5 line-clamp-1 text-[8px] tracking-wide text-white/65">{brandIdentity.tagline}</p>
                </div>
              </div>
            </div>
            <div className={`relative flex min-h-0 flex-1 pt-3 ${orientation === "portrait" ? "flex-col items-center gap-2 text-center" : "items-center gap-4"}`}>
              <div className={`shrink-0 overflow-hidden rounded-md border-2 border-white/80 bg-white/10 ${orientation === "portrait" ? "h-[94px] w-[72px]" : "h-[108px] w-[82px]"}`}>
                {draft.avatar ? (
                  <img src={draft.avatar} alt={`Ảnh ${draft.name || draft.username}`} crossOrigin="anonymous" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-3xl font-bold text-white/80">{(draft.name || draft.username || "N").trim().charAt(0).toUpperCase()}</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className={`line-clamp-2 font-black leading-[1.15] ${orientation === "portrait" ? "text-[14px]" : "text-[16px]"}`}>{draft.name || "Chưa cập nhật họ tên"}</p>
                <p className="mt-1 line-clamp-2 text-[10px] font-semibold" style={{ color: brandIdentity.accentColor }}>{displayTitle}</p>
                <div className="mt-2 inline-flex max-w-full items-center rounded border border-white/20 bg-white/10 px-2 py-1">
                  <span className="truncate font-mono text-[11px] font-bold tracking-wider">{staffCode}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[9px] text-white/75">{draft.branch || "Chưa cập nhật chi nhánh"}</p>
              </div>
            </div>
          </div>

          <div ref={backRef} className={`employee-id-card-face relative mx-auto flex max-w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-lg ${faceSizeClass}`}>
            <div className="absolute left-0 top-0 h-2 w-full bg-[var(--color-primary,#0F2F3D)]" />
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 pt-1">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary,#0F2F3D)]">Thông tin nhân sự</p>
                <p className="mt-0.5 text-[8px] text-slate-500">Mã nhân viên: {staffCode}</p>
              </div>
              {brandIdentity.logoUrl && <img src={brandIdentity.logoUrl} alt="Logo thương hiệu" crossOrigin="anonymous" className="h-7 max-w-16 object-contain" />}
            </div>
            <div className={`flex min-h-0 flex-1 py-2 ${orientation === "portrait" ? "flex-col items-center gap-2" : "items-center gap-3"}`}>
              <div className={`grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-2 text-[8px] leading-tight ${orientation === "portrait" ? "w-full" : ""}`}>
                <div className="min-w-0"><p className="font-bold text-slate-500">CHỨC DANH</p><p className="mt-1 line-clamp-1 font-semibold">{displayTitle}</p></div>
                <div className="min-w-0"><p className="font-bold text-slate-500">CHI NHÁNH</p><p className="mt-1 line-clamp-1 font-semibold">{draft.branch || "Chưa cập nhật"}</p></div>
                <div className="min-w-0"><p className="font-bold text-slate-500">ĐIỆN THOẠI</p><p className="mt-1 line-clamp-1 font-semibold">{draft.phone || "Chưa cập nhật"}</p></div>
                <div className="min-w-0"><p className="font-bold text-slate-500">EMAIL CÔNG VIỆC</p><p className="mt-1 line-clamp-1 font-semibold">{draft.email || "Chưa cập nhật"}</p></div>
                <div className="col-span-2 min-w-0"><p className="font-bold text-slate-500">PHÒNG BAN / LĨNH VỰC</p><p className="mt-1 line-clamp-1 font-semibold">{practiceAreas}</p></div>
              </div>
              <div className="flex w-[62px] shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-slate-200 bg-white p-1">
                {qrImage ? <img src={qrImage} alt="QR lưu thông tin công việc" className="h-[54px] w-[54px]" /> : <div className="h-[54px] w-[54px] animate-pulse rounded bg-slate-100" />}
                <span className="text-[6px] font-bold tracking-wide text-slate-500">LƯU LIÊN HỆ</span>
              </div>
            </div>
            <div className={`flex border-t border-slate-200 pt-2 text-[8px] text-slate-500 ${orientation === "portrait" ? "flex-col items-center gap-1 text-center" : "items-end justify-between"}`}>
              <span>Ngày vào làm: {formatDate(draft.start_date)}</span>
              <span className="font-bold tracking-wide" style={{ color: brandIdentity.primaryColor }}>{brandIdentity.companyName}</span>
            </div>
          </div>
          </div>
        </div>

        <footer className="employee-id-actions flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
          {saveStatus && (
            <p role={saveStatus.type === "error" ? "alert" : "status"} aria-live="polite" className={`mr-auto text-xs font-semibold ${saveStatus.type === "error" ? "text-red-700" : "text-emerald-700"}`}>
              {saveStatus.message}
            </p>
          )}
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={() => void saveInformation()} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
            <Save size={16} /> {isSaving ? "Đang lưu..." : "Lưu thông tin"}
          </button>
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={() => downloadPng("front")} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <FileImage size={16} /> {exporting === "front" ? "Đang tạo..." : "PNG mặt trước"}
          </button>
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={() => downloadPng("back")} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Download size={16} /> {exporting === "back" ? "Đang tạo..." : "PNG mặt sau"}
          </button>
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={downloadPdf} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
            <FileText size={16} /> {exporting === "pdf" ? "Đang tạo PDF..." : "Tải PDF CR80"}
          </button>
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={downloadCmykPdf} className="inline-flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-slate-50 disabled:opacity-50">
            <Download size={16} /> {exporting === "cmyk" ? "Đang tạo PDF..." : "PDF CMYK"}
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-slate-50">
            <Printer size={16} /> In 2 mặt
          </button>
        </footer>
      </section>
    </div>
  );
}