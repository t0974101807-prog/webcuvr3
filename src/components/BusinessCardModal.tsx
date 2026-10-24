import React, { useEffect, useRef, useState } from "react";
import { Download, FileImage, FileText, Pencil, Printer, QrCode, Save, X } from "lucide-react";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { useBrandIdentity } from "../hooks/useBrandIdentity";
import { fetchApi } from "../utils/api";
import { mapRoleToDb } from "../utils/role";
import type { EmployeeCardUser } from "./EmployeeIDCardModal";
import { canvasToCmykPrintPdf } from "../utils/printReadyCardPdf";
import { captureCanvas as html2canvasRgbSafe } from "../utils/captureCanvas";

interface BusinessCardModalProps {
  user: EmployeeCardUser;
  onClose: () => void;
}

interface BusinessCardDraft {
  name: string;
  staffCode: string;
  title: string;
  phone: string;
  email: string;
  branch: string;
  companyName: string;
  companyPhone: string;
  companyEmail: string;
  tagline: string;
  website: string;
  address: string;
  logoUrl: string;
}

const CARD_WIDTH_MM = 90;
const CARD_HEIGHT_MM = 54;

function safeFilename(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "danh-thiep";
}

function escapeVCardValue(value?: string) {
  return (value || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

export default function BusinessCardModal({ user, onClose }: BusinessCardModalProps) {
  const { brandIdentity, setBrandIdentity } = useBrandIdentity();
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<BusinessCardDraft>(() => ({
    name: user.name || "",
    staffCode: user.staff_code || "",
    title: user.title || user.role || "",
    phone: user.phone || "",
    email: user.email || "",
    branch: user.branch || "",
    companyName: brandIdentity.companyName,
    companyPhone: brandIdentity.phone,
    companyEmail: brandIdentity.email,
    tagline: brandIdentity.tagline,
    website: brandIdentity.website,
    address: brandIdentity.address,
    logoUrl: brandIdentity.logoUrl,
  }));
  const editedFields = useRef(new Set<keyof BusinessCardDraft>());
  const [qrImage, setQrImage] = useState("");
  const [exporting, setExporting] = useState<"png" | "rgb" | "cmyk" | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const filename = safeFilename(`danh-thiep-${draft.staffCode || user.username}-${draft.name}`);
  const displayTitle = draft.title || "Nhân viên";
  const canManageBrandIdentity = ["admin", "director"].includes(mapRoleToDb(String(user.role || "")));

  useEffect(() => {
    setDraft(current => ({
      ...current,
      companyName: editedFields.current.has("companyName") ? current.companyName : brandIdentity.companyName,
      companyPhone: editedFields.current.has("companyPhone") ? current.companyPhone : brandIdentity.phone,
      companyEmail: editedFields.current.has("companyEmail") ? current.companyEmail : brandIdentity.email,
      tagline: editedFields.current.has("tagline") ? current.tagline : brandIdentity.tagline,
      website: editedFields.current.has("website") ? current.website : brandIdentity.website,
      address: editedFields.current.has("address") ? current.address : brandIdentity.address,
      logoUrl: editedFields.current.has("logoUrl") ? current.logoUrl : brandIdentity.logoUrl,
    }));
  }, [brandIdentity.address, brandIdentity.companyName, brandIdentity.email, brandIdentity.logoUrl, brandIdentity.phone, brandIdentity.tagline, brandIdentity.website]);

  const updateDraft = (field: keyof BusinessCardDraft, value: string) => {
    editedFields.current.add(field);
    setDraft(current => ({ ...current, [field]: value }));
    setSaveStatus(null);
  };

  const saveInformation = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const employeeResponse = await fetchApi(`/api/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          staff_code: draft.staffCode,
          title: draft.title,
          phone: draft.phone,
          email: draft.email,
          branch: draft.branch,
        }),
      });
      const employeeResult = await employeeResponse.json().catch(() => ({}));
      if (!employeeResponse.ok || employeeResult.success === false) {
        throw new Error(employeeResult.message || employeeResult.error || "Không thể lưu thông tin nhân viên.");
      }

      if (!canManageBrandIdentity) {
        setSaveStatus({
          type: "success",
          message: "Đã lưu hồ sơ nhân viên. Thông tin công ty chỉ được lưu dùng chung bởi quản trị viên hoặc giám đốc.",
        });
        return;
      }

      const brandResponse = await fetchApi("/api/system/brand-identity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...brandIdentity,
          companyName: draft.companyName,
          tagline: draft.tagline,
          phone: draft.companyPhone,
          email: draft.companyEmail,
          website: draft.website,
          address: draft.address,
          logoUrl: draft.logoUrl,
        }),
      });
      const brandResult = await brandResponse.json().catch(() => ({}));
      if (!brandResponse.ok || !brandResult.success) {
        throw new Error(brandResult.error || "Đã lưu hồ sơ nhân viên nhưng không thể lưu bộ nhận diện thương hiệu.");
      }

      setBrandIdentity(brandResult.data);
      window.dispatchEvent(new Event("brand-identity-updated"));
      setSaveStatus({ type: "success", message: "Đã lưu hồ sơ nhân viên và bộ nhận diện thương hiệu." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể lưu thông tin danh thiếp.";
      setSaveStatus({ type: "error", message });
      console.error("[BusinessCardModal] Failed to save card information:", error);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const vCard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${escapeVCardValue(draft.name || user.username)}`,
      `ORG:${escapeVCardValue(draft.companyName)}`,
      `TITLE:${escapeVCardValue(displayTitle)}`,
      `TEL;TYPE=WORK,VOICE:${escapeVCardValue(draft.phone || draft.companyPhone)}`,
      `EMAIL;TYPE=WORK:${escapeVCardValue(draft.email || draft.companyEmail)}`,
      `URL:${escapeVCardValue(draft.website)}`,
      `ADR;TYPE=WORK:;;${escapeVCardValue(draft.address)}`,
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
  }, [brandIdentity.primaryColor, displayTitle, draft.address, draft.companyName, draft.email, draft.name, draft.phone, draft.website, user.username]);

  const capture = async (element: HTMLDivElement | null) => {
    if (!element) throw new Error("Không tìm thấy mặt danh thiếp để xuất.");
    const canvas = await html2canvasRgbSafe(element, { scale: 4, useCORS: true, backgroundColor: "#FFFFFF" });
    return canvas;
  };

  const downloadPngs = async () => {
    setExporting("png");
    try {
      const [front, back] = await Promise.all([capture(frontRef.current), capture(backRef.current)]);
      [front, back].forEach((canvas, index) => {
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = `${filename}-${index === 0 ? "mat-truoc" : "mat-sau"}-RGB.png`;
        link.click();
      });
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo ảnh danh thiếp.");
    } finally {
      setExporting(null);
    }
  };

  const downloadRgbPdf = async () => {
    setExporting("rgb");
    try {
      const [front, back] = await Promise.all([capture(frontRef.current), capture(backRef.current)]);
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [CARD_WIDTH_MM, CARD_HEIGHT_MM], compress: true });
      pdf.addImage(front.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, CARD_WIDTH_MM, CARD_HEIGHT_MM, undefined, "FAST");
      pdf.addPage([CARD_WIDTH_MM, CARD_HEIGHT_MM], "landscape");
      pdf.addImage(back.toDataURL("image/jpeg", 0.96), "JPEG", 0, 0, CARD_WIDTH_MM, CARD_HEIGHT_MM, undefined, "FAST");
      pdf.save(`${filename}-90x54mm-RGB.pdf`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo PDF RGB.");
    } finally {
      setExporting(null);
    }
  };

  const downloadCmykPdf = async () => {
    setExporting("cmyk");
    try {
      const [front, back] = await Promise.all([capture(frontRef.current), capture(backRef.current)]);
      const pdf = canvasToCmykPrintPdf([front, back], CARD_WIDTH_MM, CARD_HEIGHT_MM);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf);
      link.download = `${filename}-90x54mm-CMYK.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo PDF CMYK.");
    } finally {
      setExporting(null);
    }
  };

  const brandStyle = {
    "--brand-primary": brandIdentity.primaryColor,
    "--brand-accent": brandIdentity.accentColor,
    "--brand-dark": brandIdentity.darkColor
  } as React.CSSProperties;

  return (
    <div className="business-card-overlay fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 md:p-6" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <style>{`
        @media print {
          @page { size: 90mm 54mm; margin: 0; }
          html, body { width: 90mm !important; height: 54mm !important; margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden !important; }
          .business-card-overlay { position: static !important; display: block !important; inset: auto !important; padding: 0 !important; background: transparent !important; }
          .business-card-dialog { display: block !important; width: auto !important; max-width: none !important; max-height: none !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; }
          .business-card-header, .business-card-actions, .business-card-editor { display: none !important; }
          .business-card-content { display: block !important; overflow: visible !important; }
          .business-card-preview { display: block !important; position: fixed !important; inset: 0 !important; width: 90mm !important; gap: 0 !important; padding: 0 !important; background: white !important; visibility: visible !important; }
          .business-card-face, .business-card-face * { visibility: visible !important; }
          .business-card-face { width: 90mm !important; height: 54mm !important; min-height: 54mm !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .business-card-face:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
      <section className="business-card-dialog flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="business-card-title">
        <header className="business-card-header flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="business-card-title" className="text-lg font-bold text-slate-900">Danh thiếp cá nhân</h2>
            <p className="mt-1 text-xs text-slate-500">Hai mặt · 90 × 54 mm · PNG RGB · PDF RGB hoặc CMYK</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-2 text-slate-500 hover:bg-slate-100" aria-label="Đóng danh thiếp" title="Đóng"><X size={19} /></button>
        </header>

        <div className="business-card-content min-h-0 flex-1 overflow-y-auto">
          <details className="business-card-editor border-b border-slate-200 bg-white px-5 py-3" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800">
              <Pencil size={15} /> Chỉnh sửa thông tin file xuất
              <span className="ml-auto text-xs font-normal text-slate-500">Lưu hồ sơ và nhận diện sau khi chỉnh sửa</span>
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-slate-600">Họ và tên
                <input value={draft.name} onChange={event => updateDraft("name", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Mã nhân viên
                <input value={draft.staffCode} onChange={event => updateDraft("staffCode", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Chức danh
                <input value={draft.title} onChange={event => updateDraft("title", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Chi nhánh
                <input value={draft.branch} onChange={event => updateDraft("branch", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Điện thoại cá nhân
                <input value={draft.phone} onChange={event => updateDraft("phone", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Email cá nhân
                <input type="email" value={draft.email} onChange={event => updateDraft("email", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Tên công ty
                <input value={draft.companyName} disabled={!canManageBrandIdentity} onChange={event => updateDraft("companyName", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Khẩu hiệu
                <input value={draft.tagline} disabled={!canManageBrandIdentity} onChange={event => updateDraft("tagline", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Điện thoại công ty
                <input value={draft.companyPhone} disabled={!canManageBrandIdentity} onChange={event => updateDraft("companyPhone", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Email công ty
                <input type="email" value={draft.companyEmail} disabled={!canManageBrandIdentity} onChange={event => updateDraft("companyEmail", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Website
                <input type="url" value={draft.website} disabled={!canManageBrandIdentity} onChange={event => updateDraft("website", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">Địa chỉ công ty
                <input value={draft.address} disabled={!canManageBrandIdentity} onChange={event => updateDraft("address", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">URL logo
                <input type="url" value={draft.logoUrl} disabled={!canManageBrandIdentity} onChange={event => updateDraft("logoUrl", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500" />
              </label>
            </div>
          </details>

          <div className="business-card-preview grid gap-4 overflow-y-auto bg-slate-100 p-4 md:grid-cols-2 md:p-6" style={brandStyle}>
          <div ref={frontRef} className="business-card-face relative mx-auto flex h-[204px] w-[340px] max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            <div className="flex w-[35%] flex-col items-center justify-center gap-3 bg-[var(--brand-primary)] p-3 text-center text-white">
              {draft.logoUrl && <img src={draft.logoUrl} alt="Logo" crossOrigin="anonymous" className="max-h-14 max-w-full object-contain" />}
              <span className="text-[8px] font-semibold leading-tight text-white/80">{draft.tagline}</span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-center p-4 text-[var(--brand-dark)]">
              <h3 className="line-clamp-2 text-[15px] font-black leading-tight">{draft.name || user.username}</h3>
              <p className="mt-1 line-clamp-1 text-[9px] font-semibold" style={{ color: brandIdentity.accentColor }}>{displayTitle}</p>
              <div className="my-3 h-px w-12" style={{ backgroundColor: brandIdentity.accentColor }} />
              <div className="space-y-1 text-[8px] leading-tight">
                {draft.phone && <p className="truncate">{draft.phone}</p>}
                {draft.email && <p className="truncate">{draft.email}</p>}
                {draft.website && <p className="truncate">{draft.website}</p>}
                {draft.branch && <p className="truncate">{draft.branch}</p>}
              </div>
              <p className="mt-3 truncate text-[7px] font-bold uppercase tracking-wider" style={{ color: brandIdentity.primaryColor }}>{draft.companyName}</p>
            </div>
            <span className="absolute bottom-0 right-0 h-1 w-full" style={{ backgroundColor: brandIdentity.accentColor }} />
          </div>

          <div ref={backRef} className="business-card-face relative mx-auto flex h-[204px] w-[340px] max-w-full flex-col items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-5 text-center shadow-lg">
            <span className="absolute left-0 top-0 h-2 w-full" style={{ backgroundColor: brandIdentity.primaryColor }} />
            {draft.logoUrl && <img src={draft.logoUrl} alt="Logo" crossOrigin="anonymous" className="max-h-12 max-w-40 object-contain" />}
            <h3 className="mt-2 text-[13px] font-black" style={{ color: brandIdentity.primaryColor }}>{draft.companyName}</h3>
            <p className="mt-0.5 text-[8px] text-slate-500">{draft.tagline}</p>
            <div className="mt-3 flex w-full items-center justify-center gap-3">
              {qrImage ? <img src={qrImage} alt="QR lưu liên hệ" className="h-16 w-16" /> : <div className="h-16 w-16 animate-pulse rounded bg-slate-100" />}
              <div className="max-w-[180px] space-y-1 text-left text-[8px] leading-tight text-slate-600">
                {draft.companyPhone && <p className="truncate">{draft.companyPhone}</p>}
                {draft.companyEmail && <p className="truncate">{draft.companyEmail}</p>}
                {draft.website && <p className="truncate">{draft.website}</p>}
                {draft.address && <p className="line-clamp-2">{draft.address}</p>}
                <p className="flex items-center gap-1 font-semibold" style={{ color: brandIdentity.accentColor }}><QrCode size={9} /> Quét để lưu liên hệ</p>
              </div>
            </div>
            <span className="absolute bottom-0 right-0 h-1 w-full" style={{ backgroundColor: brandIdentity.accentColor }} />
          </div>
          </div>
        </div>

        <footer className="business-card-actions flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">
          {saveStatus && (
            <p role={saveStatus.type === "error" ? "alert" : "status"} aria-live="polite" className={`mr-auto text-xs font-semibold ${saveStatus.type === "error" ? "text-red-700" : "text-emerald-700"}`}>
              {saveStatus.message}
            </p>
          )}
          <button type="button" disabled={isSaving || Boolean(exporting)} onClick={saveInformation} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
            <Save size={16} /> {isSaving ? "Đang lưu..." : "Lưu thông tin"}
          </button>
          <button type="button" disabled={Boolean(exporting)} onClick={downloadPngs} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <FileImage size={16} /> {exporting === "png" ? "Đang tạo PNG..." : "PNG RGB · 2 mặt"}
          </button>
          <button type="button" disabled={Boolean(exporting)} onClick={downloadRgbPdf} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Download size={16} /> {exporting === "rgb" ? "Đang tạo PDF..." : "PDF RGB"}
          </button>
          <button type="button" disabled={Boolean(exporting)} onClick={downloadCmykPdf} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
            <FileText size={16} /> {exporting === "cmyk" ? "Đang tạo PDF..." : "PDF CMYK in 2 mặt"}
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-slate-50">
            <Printer size={16} /> In 2 mặt
          </button>
        </footer>
      </section>
    </div>
  );
}
