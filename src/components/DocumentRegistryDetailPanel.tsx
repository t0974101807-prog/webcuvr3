import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileUp, History, X } from "lucide-react";
import { DOCUMENT_TEXT_MATCH_THRESHOLD } from "../modules/document_registry/documentRegistryQuality";
import type { DocumentRegistryExportRecord } from "../utils/documentRegistryExport";
import { formatDateDDMMYYYY } from "../utils/dateFormat";
import { normalizeBranchName } from "../utils/branch";
import DateInput from "./DateInput";

export type DocumentRegistryItem = DocumentRegistryExportRecord & {
  id: string;
  typeId: string;
  caseId: string | null;
  branch: string;
  hasSourceDocx?: boolean | number;
  sourceDocxName?: string | null;
  responsibleUserId?: number | null;
  status: string;
  cancellationReason?: string | null;
};

export const DOCUMENT_REGISTRY_EDITABLE_FIELDS: Array<[string, string]> = [
  ["title", "Trích yếu"],
  ["documentDate", "Ngày văn bản"],
  ["customerName", "Khách hàng / bên liên quan"],
  ["responsibleUserId", "Người phụ trách"],
  ["signerName", "Người ký"],
  ["content", "Nội dung văn bản"],
  ["notes", "Ghi chú nội bộ"],
];

type Props = {
  document: DocumentRegistryItem;
  history: any[];
  statusLabel: string;
  canExport: boolean;
  canIssue: boolean;
  canCancel: boolean;
  canRequestEdit: boolean;
  canApplyAuthorizedEdit: boolean;
  exporting: boolean;
  busy: boolean;
  editGrant: any;
  users: any[];
  requestReason: string;
  requestFields: string[];
  authorizedValues: Record<string, string>;
  authorizedDirtyFields: string[];
  docxVersions: Array<{
    id: string;
    fileName: string;
    comparisonCoverage: number;
    comparedKeywords: string;
    missingKeywords: string;
    status: string;
    uploadedByName: string;
    uploadedAt: string;
    reviewerName: string | null;
    reviewedAt: string | null;
    reviewReason: string;
  }>;
  canUploadDocx: boolean;
  canReviewDocx: boolean;
  onClose: () => void;
  onExport: (format: "pdf" | "docx") => void;
  onExportOfficialDocument: (format: "pdf" | "docx") => void;
  onDownloadSourcePdf: () => void;
  onDownloadSourceWord: () => void;
  onIssue: () => void;
  onCancel: () => void;
  onRefresh: () => void;
  onRequestReasonChange: (value: string) => void;
  onToggleRequestField: (field: string, checked: boolean) => void;
  onSubmitRequest: () => void;
  onAuthorizedValueChange: (field: string, value: string) => void;
  onSubmitAuthorizedEdit: () => void;
  onUploadDocx: (file: File) => void;
  onReviewDocx: (versionId: string, decision: "approve" | "reject", reason: string) => void;
};

function userLabel(user: any) {
  return user?.name || user?.username || "";
}

function parseArray(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function DocumentRegistryDetailPanel({
  document,
  history,
  statusLabel,
  canExport,
  canIssue,
  canCancel,
  canRequestEdit,
  canApplyAuthorizedEdit,
  exporting,
  busy,
  editGrant,
  users,
  requestReason,
  requestFields,
  authorizedValues,
  authorizedDirtyFields,
  docxVersions,
  canUploadDocx,
  canReviewDocx,
  onClose,
  onExport,
  onExportOfficialDocument,
  onDownloadSourcePdf,
  onDownloadSourceWord,
  onIssue,
  onCancel,
  onRefresh,
  onRequestReasonChange,
  onToggleRequestField,
  onSubmitRequest,
  onAuthorizedValueChange,
  onSubmitAuthorizedEdit,
  onUploadDocx,
  onReviewDocx,
}: Props) {
  const grantFields = parseArray(editGrant?.approvedFields);
  const [qcReason, setQcReason] = useState("");
  const qcStatusLabels: Record<string, string> = {
    MATCHED: "Đạt ngưỡng · bản gốc giữ nguyên",
    PENDING_QC: "Cảnh báo · chờ QC",
    QC_APPROVED: "QC đã duyệt · bản gốc cập nhật",
    QC_REJECTED: "QC từ chối · bản gốc giữ nguyên",
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="document-registry-detail-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 id="document-registry-detail-title" className="font-serif text-xl font-bold text-[var(--color-primary)]">{document.registrationNumber || "Bản nháp"} · {document.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{document.typeName} · {formatDateDDMMYYYY(document.documentDate) || document.documentDate} · {statusLabel}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
      </div>
      <dl className="grid gap-3 py-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="text-slate-500">Mã hồ sơ</dt><dd className="font-medium">{document.caseId || "Văn bản độc lập"}</dd></div>
        <div><dt className="text-slate-500">Bên liên quan</dt><dd className="font-medium">{document.customerName || "—"}</dd></div>
        <div><dt className="text-slate-500">Người ký</dt><dd className="font-medium">{document.signerName || "—"}</dd></div>
        <div><dt className="text-slate-500">Chi nhánh</dt><dd className="font-medium">{normalizeBranchName(document.branch) || "—"}</dd></div>
        <div><dt className="text-slate-500">Ghi chú</dt><dd className="font-medium">{document.notes || "—"}</dd></div>
        {document.cancellationReason && <div><dt className="text-slate-500">Lý do hủy</dt><dd className="font-medium text-rose-700">{document.cancellationReason}</dd></div>}
      </dl>
      <section aria-labelledby="document-registry-saved-summary" className="mb-4 rounded-lg border border-slate-200 bg-[#fbfaf7] p-4">
        <h3 id="document-registry-saved-summary" className="font-semibold text-slate-800">Trích yếu đã đăng ký</h3>
        <p className="mt-1 text-xs text-slate-500">Nội dung này được lưu cùng số văn bản và dùng làm căn cứ đối chiếu QC với tệp Word.</p>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{document.title}</p>
      </section>
      <section aria-labelledby="document-registry-saved-content" className="mb-4 rounded-lg border border-slate-200 bg-[#fbfaf7] p-4">
        <h3 id="document-registry-saved-content" className="font-semibold text-slate-800">Nội dung văn bản</h3>
        <p className="mt-2 min-h-16 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{document.content || "Chưa nhập nội dung."}</p>
      </section>
      <div className="flex flex-wrap gap-2 border-y border-slate-100 py-3">
        {canExport && <>
          <button type="button" onClick={() => onExportOfficialDocument("docx")} disabled={exporting || !document.content?.trim()} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Download size={15} /> Tải văn bản Word</button>
          <button type="button" onClick={() => onExportOfficialDocument("pdf")} disabled={exporting || !document.content?.trim()} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Download size={15} /> Tải văn bản PDF</button>
          <button type="button" onClick={() => onExport("pdf")} disabled={exporting} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Download size={15} /> Tải trích lục PDF</button>
          <button type="button" onClick={() => onExport("docx")} disabled={exporting} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Download size={15} /> Tải trích lục Word</button>
          {Boolean(document.hasSourceDocx) && <>
            <button type="button" onClick={onDownloadSourceWord} disabled={exporting} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Download size={15} /> Tải Word gốc</button>
            <button type="button" onClick={onDownloadSourcePdf} disabled={exporting} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Download size={15} /> Tải Word gốc dạng PDF có QR</button>
          </>}
        </>}
        {canIssue && document.status === "REGISTERED" && <button type="button" onClick={onIssue} disabled={busy} className="rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Đánh dấu đã phát hành</button>}
        {canCancel && ["REGISTERED", "ISSUED"].includes(document.status) && <button type="button" onClick={onCancel} className="rounded-md border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-700">Hủy văn bản</button>}
        <button type="button" onClick={onRefresh} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"><History size={15} /> Làm mới lịch sử</button>
      </div>

      {["REGISTERED", "ISSUED"].includes(document.status) && (
        <section aria-labelledby="document-registry-word-qc" className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="document-registry-word-qc" className="font-semibold text-slate-800">Tệp Word và kiểm soát nội dung</h3>
              <p className="mt-1 text-sm text-slate-600">
                Hệ thống so toàn văn với bản Word gốc đã đăng ký (hoặc nội dung đã lưu khi cấp số). Mức tương đồng dưới {Math.round(DOCUMENT_TEXT_MATCH_THRESHOLD * 100)}% sẽ chờ QC; tệp tải lên không tự thay đổi bản gốc.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Bản Word gốc hiện tại: {document.sourceDocxName || (document.hasSourceDocx
                  ? "Đã lưu"
                  : document.content?.trim()
                    ? "Chưa có tệp; đối chiếu theo nội dung đăng ký"
                    : "Chưa có nội dung đầy đủ; tệp tải lên sẽ chờ QC")}
              </p>
            </div>
            {canUploadDocx && <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white">
              <FileUp size={16} />
              Tải Word để đối chiếu
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={busy}
                className="sr-only"
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) onUploadDocx(file);
                  event.target.value = "";
                }}
              />
            </label>}
          </div>
          {docxVersions.length > 0 ? <ol className="mt-3 space-y-2">
            {docxVersions.map(version => {
              const pendingQc = version.status === "PENDING_QC";
              const missingKeywords = parseArray(version.missingKeywords);
              return <li key={version.id} className={`rounded-md border p-3 ${pendingQc ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">{version.fileName}</span>
                  <span className={`inline-flex items-center gap-1 text-sm font-semibold ${pendingQc ? "text-amber-800" : "text-emerald-800"}`}>
                    {pendingQc ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                    {qcStatusLabels[version.status] || version.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Tải lên: {version.uploadedByName} · {version.uploadedAt} · Tương đồng toàn văn: {Math.round(version.comparisonCoverage * 100)}%
                </p>
                {pendingQc && missingKeywords.length > 0 && <p className="mt-1 text-sm text-amber-900">Một số từ trong bản gốc không có trong tệp tải lên: {missingKeywords.join(", ")}</p>}
                {version.reviewReason && <p className="mt-1 text-sm text-slate-600">Ghi chú QC: {version.reviewReason}</p>}
                {pendingQc && canReviewDocx && <div className="mt-3 space-y-2">
                  <input
                    value={qcReason}
                    onChange={event => setQcReason(event.target.value)}
                    maxLength={1000}
                    placeholder="Lý do bắt buộc nếu từ chối"
                    aria-label={`Lý do QC cho ${version.fileName}`}
                    className="w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => { onReviewDocx(version.id, "approve", qcReason); setQcReason(""); }} className="rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Duyệt và đặt làm bản chuẩn</button>
                    <button type="button" disabled={busy || !qcReason.trim()} onClick={() => { onReviewDocx(version.id, "reject", qcReason); setQcReason(""); }} className="rounded-md border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Từ chối bản Word</button>
                  </div>
                </div>}
              </li>;
            })}
          </ol> : <p className="mt-3 text-sm text-slate-500">Chưa có phiên bản Word nào được tải lên để đối chiếu với bản gốc.</p>}
        </section>
      )}

      {canRequestEdit && ["REGISTERED", "ISSUED"].includes(document.status) && !editGrant && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h3 className="font-semibold text-amber-950">Yêu cầu chỉnh sửa sau khi đăng ký</h3>
          <p className="mt-1 text-sm text-amber-900">Chỉ các trường được cấp có thẩm quyền phê duyệt mới có thể thay đổi. Số văn bản không thể sửa.</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {DOCUMENT_REGISTRY_EDITABLE_FIELDS.map(([field, label]) => <label key={field} className="flex items-center gap-2 text-sm text-amber-950"><input type="checkbox" checked={requestFields.includes(field)} onChange={event => onToggleRequestField(field, event.target.checked)} />{label}</label>)}
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input value={requestReason} onChange={event => onRequestReasonChange(event.target.value)} maxLength={1000} placeholder="Lý do chỉnh sửa (bắt buộc)" className="min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-3 py-2 text-sm" />
            <button type="button" onClick={onSubmitRequest} disabled={busy || !requestFields.length || !requestReason.trim()} className="rounded-md bg-amber-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Gửi yêu cầu</button>
          </div>
        </div>
      )}

      {editGrant && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <h3 className="font-semibold text-emerald-950">Được phép chỉnh sửa (hết hạn {editGrant.expiresAt})</h3>
          {!canApplyAuthorizedEdit && <p className="mt-2 text-sm text-emerald-900">Tài khoản chưa được cấp quyền thực hiện chỉnh sửa đã duyệt. Vui lòng liên hệ quản trị viên.</p>}
          {canApplyAuthorizedEdit && <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {grantFields.map(field => {
              const label = DOCUMENT_REGISTRY_EDITABLE_FIELDS.find(([key]) => key === field)?.[1] || field;
              const className = "w-full rounded-md border border-emerald-300 bg-white px-3 py-2";
              if (field === "responsibleUserId") return (
                <label key={field} className="space-y-1 text-sm">
                  <span>{label}</span>
                  <select value={authorizedValues[field] ?? ""} onChange={event => onAuthorizedValueChange(field, event.target.value)} className={className}>
                    <option value="">Chưa phân công</option>{users.map(item => <option key={item.id} value={item.id}>{userLabel(item)}</option>)}
                  </select>
                </label>
              );
              const maxLength = field === "content" ? 20000 : field === "notes" ? 4000 : field === "title" ? 500 : 200;
              const input = field === "notes" || field === "content"
                ? <textarea rows={field === "content" ? 8 : 2} maxLength={maxLength} value={authorizedValues[field] ?? ""} onChange={event => onAuthorizedValueChange(field, event.target.value)} className={className} />
                : field === "documentDate"
                  ? <DateInput value={authorizedValues[field] ?? ""} onChange={event => onAuthorizedValueChange(field, event.target.value)} className={className} />
                  : <input type="text" maxLength={maxLength} value={authorizedValues[field] ?? ""} onChange={event => onAuthorizedValueChange(field, event.target.value)} className={className} />;
              return <label key={field} className="space-y-1 text-sm"><span>{label}</span>{input}</label>;
            })}
          </div>
          <button type="button" onClick={onSubmitAuthorizedEdit} disabled={busy || authorizedDirtyFields.length === 0} className="mt-3 rounded-md bg-emerald-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Lưu nội dung được duyệt</button>
          </>}
        </div>
      )}

      <div className="mt-5">
        <h3 className="mb-2 font-semibold text-slate-800">Lịch sử thao tác</h3>
        {history.length === 0 ? <p className="text-sm text-slate-500">Chưa có lịch sử.</p> : <ol className="space-y-2">{history.map(item => <li key={item.id} className="rounded-md border border-slate-100 px-3 py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-slate-800">{String(item.action).replaceAll("_", " ")}</span><time className="text-xs text-slate-500">{item.performedAt}</time></div><p className="mt-1 text-slate-600">{item.performedBy}{item.reason ? ` · ${item.reason}` : ""}</p></li>)}</ol>}
      </div>
    </section>
  );
}
