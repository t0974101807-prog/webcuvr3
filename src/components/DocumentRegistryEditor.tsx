import { useEffect, useState, type FormEvent } from "react";
import { FileText, X } from "lucide-react";
import DateInput from "./DateInput";
import { fetchApi } from "../utils/api";
import { sortDocumentTypesAlphabetically } from "../modules/document_registry/documentRegistryDomain";
import { DOCUMENT_REGISTRY_TEMPLATES } from "../modules/document_registry/documentRegistryTemplates";
import type { BrandIdentity } from "../utils/brandIdentity";
import TextCorrectionReview from "./TextCorrectionReview";

export type DocumentRegistryFormValue = {
  typeId: string;
  documentDate: string;
  title: string;
  caseId: string;
  customerName: string;
  responsibleUserId: string;
  signerName: string;
  attachmentIds: string[];
  notes: string;
  content: string;
  fontSize: number;
  pageSize: "A4" | "LETTER";
  pageOrientation: "portrait" | "landscape";
  pageMarginMm: number;
  sourceDocx?: File;
};

type Props = {
  types: Array<{ id: string; name: string; code: string; isActive: number | boolean }>;
  records: any[];
  users: any[];
  saving: boolean;
  error: string;
  brandIdentity: BrandIdentity;
  onSave: (value: DocumentRegistryFormValue) => void;
  onDownloadPreview: (value: DocumentRegistryFormValue, format: "pdf" | "docx") => void;
  exporting: boolean;
  onCancel: () => void;
};

const EMPTY_FORM: DocumentRegistryFormValue = {
  typeId: "",
  documentDate: "",
  title: "",
  caseId: "",
  customerName: "",
  responsibleUserId: "",
  signerName: "",
  attachmentIds: [],
  notes: "",
  content: "",
  fontSize: 12,
  pageSize: "A4",
  pageOrientation: "portrait",
  pageMarginMm: 25,
};

export default function DocumentRegistryEditor({
  types,
  records,
  users,
  saving,
  error,
  brandIdentity,
  onSave,
  onDownloadPreview,
  exporting,
  onCancel,
}: Props) {
  const [value, setValue] = useState(EMPTY_FORM);
  const [fileCaseId, setFileCaseId] = useState("");
  const [files, setFiles] = useState<Array<{ id: string; filename: string }>>([]);
  const [filesError, setFilesError] = useState("");
  const [sourceDocx, setSourceDocx] = useState<File | null>(null);
  const [sourceDocxError, setSourceDocxError] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [templateFields, setTemplateFields] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const caseId = fileCaseId.trim();
    if (!caseId) {
      setFiles([]);
      setFilesError("");
      return () => { active = false; };
    }
    void (async () => {
      setFilesError("");
      try {
        const response = await fetchApi(`/api/files/${encodeURIComponent(caseId)}`);
        const data = await response.json();
        if (!response.ok || !Array.isArray(data)) {
          throw new Error(data?.error || "Không thể tải tài liệu hiện có của hồ sơ.");
        }
        if (active) setFiles(data);
      } catch (loadError) {
        if (active) setFilesError(loadError instanceof Error ? loadError.message : "Không thể tải tài liệu hiện có của hồ sơ.");
      }
    })();
    return () => { active = false; };
  }, [fileCaseId]);

  const update = <K extends keyof DocumentRegistryFormValue>(key: K, next: DocumentRegistryFormValue[K]) => {
    setValue(current => ({ ...current, [key]: next }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ ...value, sourceDocx: sourceDocx || undefined });
  };

  const toggleFile = (id: string) => {
    setValue(current => ({
      ...current,
      attachmentIds: current.attachmentIds.includes(id)
        ? current.attachmentIds.filter(fileId => fileId !== id)
        : [...current.attachmentIds, id],
    }));
  };

  const sortedTypes = sortDocumentTypesAlphabetically(types.filter(type => Boolean(type.isActive)));
  const availableTemplates = DOCUMENT_REGISTRY_TEMPLATES.filter(template =>
    sortedTypes.some(type => type.id === template.typeId),
  );
  const selectedTemplate = availableTemplates.find(template => template.id === templateId);
  const selectedType = sortedTypes.find(type => type.id === value.typeId);
  const canRegister = Boolean(selectedType?.isActive);
  const formattedDate = value.documentDate
    ? new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC" }).format(new Date(`${value.documentDate}T00:00:00.000Z`))
    : "Ngày … tháng … năm …";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-registry-editor-title"
        className="my-auto max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="document-registry-editor-title" className="font-serif text-xl font-bold text-[var(--color-primary)]">Thêm mới văn bản</h2>
            <p className="mt-1 text-sm text-slate-500">Soạn nội dung, xem trước văn bản và lưu để hệ thống cấp số tự động theo năm.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Đóng biểu mẫu" className="rounded-md p-2 text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <form onSubmit={submit} className="space-y-4 p-5">
          {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>Mẫu dựng sẵn (không bắt buộc)</span>
            <select
              value={templateId}
              onChange={event => {
                const nextTemplateId = event.target.value;
                const template = availableTemplates.find(item => item.id === nextTemplateId);
                setTemplateId(nextTemplateId);
                setTemplateFields({});
                if (template) {
                  setValue(current => ({
                    ...current,
                    typeId: template.typeId,
                    title: template.title,
                    content: template.buildContent({}),
                  }));
                }
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal"
            >
              <option value="">Soạn văn bản trống</option>
              {availableTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
            {selectedTemplate && <span className="block text-xs font-normal text-amber-800">Mẫu tham khảo cần được người soạn và luật sư phụ trách rà soát trước khi phát hành.</span>}
          </label>
          {selectedTemplate && (
            <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2">
              <legend className="px-1 text-sm font-semibold text-slate-700">Thông tin để điền vào mẫu</legend>
              {selectedTemplate.fields.map(templateField => (
                <label key={templateField.id} className="space-y-1 text-sm font-semibold text-slate-700">
                  <span>{templateField.label}</span>
                  <input
                    value={templateFields[templateField.id] || ""}
                    onChange={event => {
                      const nextFields = { ...templateFields, [templateField.id]: event.target.value };
                      setTemplateFields(nextFields);
                      setValue(current => ({ ...current, content: selectedTemplate.buildContent(nextFields) }));
                    }}
                    placeholder={templateField.placeholder}
                    maxLength={2000}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>
              ))}
            </fieldset>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Loại văn bản <span className="text-rose-600">*</span></span>
              <select required value={value.typeId} onChange={event => update("typeId", event.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                <option value="">{sortedTypes.length ? "Chọn loại văn bản" : "Chưa có loại văn bản đang hoạt động"}</option>
                {sortedTypes.map(type => (
                  <option key={type.id} value={type.id}>
                    {type.name} · {type.isActive ? type.code : "Đã ngừng"}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Ngày văn bản <span className="text-rose-600">*</span></span>
              <DateInput required value={value.documentDate} onChange={event => update("documentDate", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal" />
            </label>
          </div>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>Trích yếu nội dung (dữ liệu gốc của hồ sơ) <span className="text-rose-600">*</span></span>
            <input required spellCheck maxLength={500} value={value.title} onChange={event => update("title", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal" />
            <span className="block text-xs font-normal text-slate-500">Nhập trích yếu chính xác; dữ liệu này được dùng để tra cứu và phân tích hồ sơ.</span>
            <TextCorrectionReview value={value.title} onApply={next => update("title", next)} />
          </label>
          {sortedTypes.length === 0 && (
            <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Chưa có loại văn bản đang hoạt động. Vui lòng liên hệ người quản trị để kích hoạt danh mục trước khi tạo văn bản.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Mã hồ sơ (không bắt buộc)</span>
              <input
                list="document-registry-case-options"
                value={value.caseId}
                onChange={event => {
                  setValue(current => ({ ...current, caseId: event.target.value, attachmentIds: [] }));
                  setFiles([]);
                  setFilesError("");
                }}
                onBlur={() => {
                  const caseId = value.caseId.trim();
                  setFileCaseId(caseId);
                  setFiles([]);
                }}
                placeholder="Để trống nếu là văn bản độc lập"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal"
              />
              <datalist id="document-registry-case-options">
                {records.map(record => <option key={record.id} value={record.id}>{record.caseCode || record.code || record.name || record.title || record.id}</option>)}
              </datalist>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Khách hàng / bên liên quan</span>
              <input maxLength={200} value={value.customerName} onChange={event => update("customerName", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal" />
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Người phụ trách</span>
              <select value={value.responsibleUserId} onChange={event => update("responsibleUserId", event.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                <option value="">Chưa phân công</option>
                {users.map(user => <option key={user.id} value={user.id}>{user.name || user.username}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Người ký</span>
              <input maxLength={200} value={value.signerName} onChange={event => update("signerName", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 font-normal" />
            </label>
          </div>
          {value.caseId.trim() && (
            <fieldset className="rounded-md border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold text-slate-700">Tệp hồ sơ đã tải lên (tùy chọn)</legend>
              {filesError && <p role="alert" className="text-sm text-rose-700">{filesError}</p>}
              {!filesError && files.length === 0 && <p className="text-sm text-slate-500">Hồ sơ chưa có tệp đính kèm hiện hữu.</p>}
              <div className="max-h-32 space-y-2 overflow-y-auto">
                {files.map(file => (
                  <label key={file.id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={value.attachmentIds.includes(file.id)} onChange={() => toggleFile(file.id)} />
                    <FileText size={15} aria-hidden="true" />
                    <span>{file.filename}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>Tệp Word gốc (không bắt buộc)</span>
            <input
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={event => {
                const selectedFile = event.target.files?.[0] || null;
                if (selectedFile && (!selectedFile.name.toLowerCase().endsWith(".docx") || selectedFile.size > 15 * 1024 * 1024)) {
                  setSourceDocx(null);
                  setSourceDocxError("Chọn tệp .docx hợp lệ có dung lượng tối đa 15 MB.");
                  event.target.value = "";
                  return;
                }
                setSourceDocxError("");
                setSourceDocx(selectedFile);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal"
            />
            <span className="block text-xs font-normal text-slate-500">Tệp lưu riêng trong cơ sở dữ liệu. Khi tải PDF, hệ thống chuyển đổi nội bộ và thêm trang QR xác thực.</span>
            {sourceDocx && <span className="block text-xs font-normal text-slate-600">Đã chọn: {sourceDocx.name}</span>}
            {sourceDocxError && <span role="alert" className="block text-xs font-normal text-rose-700">{sourceDocxError}</span>}
          </label>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>Nội dung văn bản</span>
            <textarea
              spellCheck
              maxLength={20000}
              rows={8}
              value={value.content}
              onChange={event => update("content", event.target.value)}
              required={Boolean(value.caseId.trim())}
              placeholder="Nhập toàn văn hoặc nội dung cần xuất hiện trong văn bản..."
              className="w-full resize-y rounded-md border border-slate-300 px-3 py-2 font-normal"
            />
            <TextCorrectionReview value={value.content} onApply={next => update("content", next)} />
            {value.caseId.trim() && <span className="block text-xs font-normal text-slate-600">Văn bản liên kết hồ sơ cần có toàn văn để làm dữ liệu gốc phục vụ tra cứu và phân tích AI.</span>}
            <span className="block text-right text-xs font-normal text-slate-500">{value.content.length.toLocaleString("vi-VN")} / 20.000 ký tự</span>
          </label>
          <fieldset className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <legend className="px-1 text-sm font-semibold text-slate-700">Khổ giấy và trình bày</legend>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Cỡ chữ nội dung</span>
              <select value={value.fontSize} onChange={event => update("fontSize", Number(event.target.value))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                {[10, 11, 12, 13, 14, 16, 18, 20, 22, 24].map(size => <option key={size} value={size}>{size} pt</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Khổ giấy</span>
              <select value={value.pageSize} onChange={event => update("pageSize", event.target.value as "A4" | "LETTER")} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                <option value="A4">A4</option>
                <option value="LETTER">Letter</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Hướng trang</span>
              <select value={value.pageOrientation} onChange={event => update("pageOrientation", event.target.value as "portrait" | "landscape")} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                <option value="portrait">Dọc</option>
                <option value="landscape">Ngang</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold text-slate-700">
              <span>Lề trang</span>
              <select value={value.pageMarginMm} onChange={event => update("pageMarginMm", Number(event.target.value))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal">
                {[10, 15, 20, 25, 30].map(margin => <option key={margin} value={margin}>{margin} mm</option>)}
              </select>
            </label>
          </fieldset>
          <section aria-labelledby="document-registry-preview-title" className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h3 id="document-registry-preview-title" className="text-xs font-bold uppercase tracking-wide text-slate-600">Xem trước nội dung · A4</h3>
              <span className="text-xs text-slate-500">Cập nhật trực tiếp khi nhập</span>
            </div>
            <div className="overflow-auto rounded-md border border-[#e7dfd2] bg-[#f4f1eb] p-3 sm:p-6">
              <article
                aria-label="Bản xem trước văn bản"
                className="mx-auto w-full bg-white shadow-sm"
                style={{
                  color: brandIdentity.darkColor,
                  fontFamily: `${brandIdentity.bodyFont}, Georgia, serif`,
                  fontSize: `${value.fontSize}pt`,
                  aspectRatio: value.pageOrientation === "portrait"
                    ? value.pageSize === "A4" ? "210 / 297" : "216 / 279"
                    : value.pageSize === "A4" ? "297 / 210" : "279 / 216",
                  maxWidth: value.pageOrientation === "portrait"
                    ? value.pageSize === "A4" ? "420px" : "432px"
                    : value.pageSize === "A4" ? "594px" : "558px",
                  padding: `${value.pageMarginMm * 2}px`,
                }}
              >
                <header className="border-b pb-4 text-center" style={{ borderColor: brandIdentity.accentColor }}>
                  {brandIdentity.logoUrl && <img src={brandIdentity.logoUrl} alt="" className="mx-auto mb-2 max-h-12 max-w-36 object-contain" />}
                  <p className="font-bold" style={{ color: brandIdentity.primaryColor, fontFamily: `${brandIdentity.headingFont}, Georgia, serif`, fontSize: "1em" }}>{brandIdentity.companyName}</p>
                  {brandIdentity.tagline && <p className="mt-1 text-[10px]">{brandIdentity.tagline}</p>}
                  <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide">{selectedType?.name || "Loại văn bản"}</p>
                  <p className="mt-1 text-[10px]">Số: cấp tự động sau khi lưu</p>
                </header>
                <div className="py-6 text-center">
                  <h4 className="font-bold" style={{ fontFamily: `${brandIdentity.headingFont}, Georgia, serif`, fontSize: "1.2em" }}>{value.title || "Trích yếu / tên văn bản"}</h4>
                  <p className="mt-3 text-xs">{formattedDate}</p>
                </div>
                <div className="min-h-56 whitespace-pre-wrap break-words leading-relaxed">
                  {value.content || <span className="text-slate-400">Nội dung văn bản sẽ hiển thị tại đây khi bạn nhập.</span>}
                </div>
                {value.signerName && <div className="mt-10 text-right text-sm"><p className="font-semibold">Người ký</p><p className="mt-8">{value.signerName}</p></div>}
                <footer className="mt-10 border-t pt-3 text-center text-[9px]" style={{ borderColor: brandIdentity.accentColor }}>
                  {brandIdentity.legalName || brandIdentity.companyName}
                </footer>
              </article>
            </div>
          </section>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>Ghi chú nội bộ</span>
            <textarea maxLength={4000} rows={3} value={value.notes} onChange={event => update("notes", event.target.value)} className="w-full resize-y rounded-md border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Đóng</button>
            <button type="button" disabled={exporting || !value.content.trim()} onClick={() => onDownloadPreview(value, "docx")} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
              {exporting ? "Đang tạo tệp…" : "Tải Word xem trước"}
            </button>
            <button type="button" disabled={exporting || !value.content.trim()} onClick={() => onDownloadPreview(value, "pdf")} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
              {exporting ? "Đang tạo tệp…" : "Tải PDF xem trước"}
            </button>
            <button type="submit" disabled={saving || !canRegister} className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Đang lưu và cấp số…" : "Lưu và cấp số"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
