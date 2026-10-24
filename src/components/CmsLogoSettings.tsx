import type { ChangeEvent } from "react";
import { Check, Image, LayoutDashboard, Save, Trash2, Upload, Users, type LucideIcon } from "lucide-react";
import { CmsPreviewImage } from "./adminDashboard/AdminDashboardPrimitives";
import { OFFICIAL_BRAND_LOGO_URL } from "../utils/brandIdentity";

type LogoField = "logo_url" | "logo_cms_url" | "logo_portal_url";

interface CmsLogoSettingsProps {
  values: Record<LogoField, string>;
  onChange: (field: LogoField, value: string) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>, field: LogoField) => void;
  onRestore: (field: LogoField, fallbackUrl: string) => void;
  onSave: () => void;
  isUploading: boolean;
  isSaving: boolean;
  saveResult: boolean | null;
  error: string;
  showSaveButton?: boolean;
}

const toneClasses = {
  amber: {
    icon: "bg-amber-50 text-amber-700",
    upload: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
  },
  emerald: {
    icon: "bg-emerald-50 text-emerald-700",
    upload: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
  },
  blue: {
    icon: "bg-blue-50 text-blue-700",
    upload: "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100"
  }
} as const;

export default function CmsLogoSettings({
  values,
  onChange,
  onUpload,
  onRestore,
  onSave,
  isUploading,
  isSaving,
  saveResult,
  error,
  showSaveButton = true
}: CmsLogoSettingsProps) {
  const logoOptions: { field: LogoField; title: string; preview: string; fallback: string; name: string; icon: LucideIcon; tint: keyof typeof toneClasses }[] = [
    {
      field: "logo_url",
      title: "Logo chính của Website",
      preview: "Xem trước trên nền tối (Navbar / Website)",
      fallback: OFFICIAL_BRAND_LOGO_URL,
      name: "ÁNH DƯƠNG LAW",
      icon: Image,
      tint: "amber"
    },
    {
      field: "logo_cms_url",
      title: "Logo Hệ thống Quản lý CMS",
      preview: "Xem trước trên thanh tiêu đề CMS",
      fallback: values.logo_url || OFFICIAL_BRAND_LOGO_URL,
      name: "Ánh Dương Law CMS",
      icon: LayoutDashboard,
      tint: "emerald"
    },
    {
      field: "logo_portal_url",
      title: "Logo Quản lý & Cổng Khách Hàng",
      preview: "Xem trước trên Cổng Khách Hàng",
      fallback: values.logo_url || OFFICIAL_BRAND_LOGO_URL,
      name: "Cổng Khách Hàng",
      icon: Users,
      tint: "blue"
    }
  ];

  return (
    <section className="space-y-5" aria-label="Cấu hình logo các khu vực hệ thống">
      {showSaveButton && (
        <header className="flex justify-end border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving || isUploading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveResult === true ? <Check size={16} /> : <Save size={16} />}
            {isSaving ? "Đang lưu..." : saveResult === true ? "Đã lưu cấu hình logo" : "Lưu cấu hình logo"}
          </button>
        </header>
      )}

      {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {saveResult === false && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">Không thể lưu cấu hình logo. Vui lòng thử lại.</p>}

      <div className="grid gap-4">
        {logoOptions.map(({ field, title, preview, fallback, name, icon: Icon, tint }) => {
          const currentLogo = values[field];
          const tone = toneClasses[tint];
          return (
            <article key={field} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center gap-2">
                <span className={`rounded-md p-1.5 ${tone.icon}`}><Icon size={15} /></span>
                <h4 className="text-sm font-bold text-slate-800">{title}</h4>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Tải ảnh lên từ máy tính
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 font-bold ${tone.upload}`}>
                      <Upload size={14} /> Tải mới
                      <input type="file" accept="image/*" onChange={event => onUpload(event, field)} className="sr-only" />
                    </span>
                    <button type="button" onClick={() => onRestore(field, fallback)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      Khôi phục mặc định
                    </button>
                    {values[field] && (
                      <button type="button" onClick={() => onChange(field, "")} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                        <Trash2 size={13} /> Bỏ logo
                      </button>
                    )}
                    {isUploading && <span className="text-xs font-semibold text-slate-600" role="status">Đang tải...</span>}
                  </span>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Hoặc đường dẫn URL ảnh
                  <input
                    type="url"
                    value={values[field]}
                    onChange={event => onChange(field, event.target.value)}
                    placeholder={`${OFFICIAL_BRAND_LOGO_URL} hoặc https://...`}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                  />
                </label>

                <div className="rounded-lg border border-slate-700 bg-slate-900 p-3">
                  <p className="mb-2 text-[11px] font-semibold text-slate-100">{preview}</p>
                  <div className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 p-2">
                    {currentLogo
                      ? <CmsPreviewImage src={currentLogo} alt={`${title} xem trước`} className="h-8 object-contain" loading="eager" />
                      : <span className="h-8 flex-1 text-xs italic text-slate-400">Chưa cấu hình logo</span>}
                    <span className="text-xs font-bold text-white">{name}</span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p className="text-xs leading-5 text-slate-600">Ảnh tải lên được lưu ngay sau khi hoàn tất. Các URL vừa chỉnh cần bấm “Lưu cấu hình logo” để áp dụng.</p>
    </section>
  );
}
