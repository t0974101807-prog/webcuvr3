import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FilePlus2, FileText, RefreshCw } from "lucide-react";
import { useBrandIdentity } from "../hooks/useBrandIdentity";
import { fetchApi } from "../utils/api";
import {
  createDocumentRegistryListPdf,
  createDocumentRegistryOfficialPdfBlob,
  createDocumentRegistryOfficialWordBlob,
  createDocumentRegistryPdf,
  createDocumentRegistryWordBlob,
} from "../utils/documentRegistryExport";
import { mapRoleToDb } from "../utils/role";
import DocumentRegistryEditor, { type DocumentRegistryFormValue } from "./DocumentRegistryEditor";
import DocumentRegistryDetailPanel, {
  DOCUMENT_REGISTRY_EDITABLE_FIELDS,
  type DocumentRegistryItem,
} from "./DocumentRegistryDetailPanel";
import DocumentRegistryManagement from "./DocumentRegistryManagement";
import DocumentRegistryList, { type DocumentRegistryFilters } from "./DocumentRegistryList";

type RegistryDocument = DocumentRegistryItem & { createdById?: number };

type EditRequest = {
  id: string;
  documentId: string;
  registrationNumber: string;
  title: string;
  requesterName: string;
  requesterId: number;
  reason: string;
  requestedFields: string | string[];
  proposedValues: string | Record<string, unknown>;
};

type DocxVersion = {
  id: string;
  documentId: string;
  fileName: string;
  comparisonCoverage: number;
  comparedKeywords: string;
  missingKeywords: string;
  status: "MATCHED" | "PENDING_QC" | "QC_APPROVED" | "QC_REJECTED";
  uploadedByName: string;
  uploadedAt: string;
  reviewerName: string | null;
  reviewedAt: string | null;
  reviewReason: string;
};

type PendingDocxVersion = {
  id: string;
  documentId: string;
  registrationNumber: string;
  title: string;
  fileName: string;
  comparisonCoverage: number;
  missingKeywords: string;
  uploadedByName: string;
  uploadedAt: string;
};

type Props = {
  user: any;
  myPermissions: Record<string, boolean> | null;
  users: any[];
  records: any[];
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Bản nháp",
  REGISTERED: "Đã đăng ký",
  ISSUED: "Đã phát hành",
  CANCELLED: "Đã hủy",
};

async function apiRequest(path: string, method = "GET", body?: unknown) {
  const options: RequestInit = { method };
  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetchApi(path, options);
  const payload = await response.json();
  if (!response.ok || payload?.success !== true) {
    throw new Error(payload?.error || "Không thể hoàn tất thao tác với sổ đăng ký văn bản.");
  }
  return payload;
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

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileSafeName(value: string) {
  return value.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 100) || "van-ban";
}

function userLabel(user: any) {
  return user?.name || user?.username || "";
}

export default function DocumentRegistryModule({ user, myPermissions, users, records }: Props) {
  const { brandIdentity, isLoading: brandLoading, loadError: brandError, retryLoad } = useBrandIdentity();
  const role = mapRoleToDb(user?.role);
  const isAdmin = ["admin", "director"].includes(role);
  const can = (permission: string) => isAdmin || Boolean(myPermissions?.[permission]);
  const [documents, setDocuments] = useState<RegistryDocument[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [pendingRequests, setPendingRequests] = useState<EditRequest[]>([]);
  const [pendingDocxVersions, setPendingDocxVersions] = useState<PendingDocxVersion[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState<DocumentRegistryFilters>({ query: "", year: "", typeId: "", status: "", dateFrom: "", dateTo: "" });
  const [searchInput, setSearchInput] = useState("");
  const [selected, setSelected] = useState<RegistryDocument | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [docxVersions, setDocxVersions] = useState<DocxVersion[]>([]);
  const [editGrant, setEditGrant] = useState<any>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [showManagement, setShowManagement] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [qualityControlWarning, setQualityControlWarning] = useState("");
  const [editorError, setEditorError] = useState("");
  const [reviewingRequest, setReviewingRequest] = useState<EditRequest | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [requestReason, setRequestReason] = useState("");
  const [requestFields, setRequestFields] = useState<string[]>([]);
  const [authorizedValues, setAuthorizedValues] = useState<Record<string, string>>({});
  const [authorizedDirtyFields, setAuthorizedDirtyFields] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters(current => current.query === searchInput ? current : { ...current, query: searchInput });
      setPagination(current => ({ ...current, page: 1 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(pagination.page), pageSize: String(pagination.pageSize) });
    Object.entries(filters).forEach(([key, value]) => {
      if (value.trim()) params.set(key, value.trim());
    });
    return params.toString();
  }, [filters, pagination.page, pagination.pageSize]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest(`/api/document-registry?${queryString}`);
      setDocuments(Array.isArray(result.data) ? result.data : []);
      setPagination(current => ({ ...current, ...(result.pagination || {}) }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải sổ đăng ký văn bản.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  const loadMetadata = useCallback(async () => {
    try {
      const typeResult = await apiRequest("/api/document-registry/types");
      setTypes(Array.isArray(typeResult.data) ? typeResult.data : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải cấu hình sổ đăng ký.");
    }
  }, []);

  const loadPendingRequests = useCallback(async () => {
    if (!can("approveDocumentEdit")) {
      setPendingRequests([]);
      return;
    }
    try {
      const result = await apiRequest("/api/document-registry/edit-requests?status=PENDING");
      setPendingRequests(Array.isArray(result.data) ? result.data : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải yêu cầu chỉnh sửa.");
    }
  }, [myPermissions, role]);

  const loadPendingDocxVersions = useCallback(async () => {
    if (!can("approveDocumentEdit")) {
      setPendingDocxVersions([]);
      return;
    }
    try {
      const result = await apiRequest("/api/document-registry/qc/pending");
      setPendingDocxVersions(Array.isArray(result.data) ? result.data : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải hàng chờ QC Word.");
    }
  }, [myPermissions, role]);

  const refresh = useCallback(async () => {
    setError("");
    setSuccess("");
    setQualityControlWarning("");
    await Promise.all([loadList(), loadMetadata(), loadPendingRequests(), loadPendingDocxVersions()]);
  }, [loadList, loadMetadata, loadPendingRequests, loadPendingDocxVersions]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadDocument = async (id: string) => {
    setError("");
    setSuccess("");
    try {
      const [detail, historyResult] = await Promise.all([
        apiRequest(`/api/document-registry/${encodeURIComponent(id)}`),
        apiRequest(`/api/document-registry/${encodeURIComponent(id)}/history`),
      ]);
      const versionResult = await apiRequest(`/api/document-registry/${encodeURIComponent(id)}/docx-versions`);
      setSelected(detail.data);
      setHistory(Array.isArray(historyResult.data) ? historyResult.data : []);
      setDocxVersions(Array.isArray(versionResult.data) ? versionResult.data : []);
      if (can("requestDocumentEdit") || can("approveDocumentEdit") || can("editAuthorizedDocument")) {
        const grant = await apiRequest(`/api/document-registry/${encodeURIComponent(id)}/edit-grant`);
        setEditGrant(grant.data);
        const approvedFields = parseArray(grant.data?.approvedFields);
        setAuthorizedValues(Object.fromEntries(approvedFields.map(field => {
          const value = (detail.data as RegistryDocument)[field as keyof RegistryDocument];
          const text = value == null ? "" : String(value);
          return [field, field === "documentDate" ? text.slice(0, 10) : text];
        })));
        setAuthorizedDirtyFields([]);
      } else {
        setEditGrant(null);
        setAuthorizedValues({});
        setAuthorizedDirtyFields([]);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải chi tiết văn bản.");
    }
  };

  const downloadSourceWord = async () => {
    if (!selected) return;
    setExporting(true);
    setError("");
    try {
      const response = await fetchApi(`/api/document-registry/${encodeURIComponent(selected.id)}/source-docx`);
      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json") ? await response.json() : null;
        throw new Error(payload?.error || `Không thể tải Word gốc (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      downloadBlob(blob, `${fileSafeName(selected.registrationNumber || selected.title)}-ban-goc.docx`);
      setSuccess("Đã tải tệp Word gốc.");
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Không thể tải Word gốc.");
    } finally {
      setExporting(false);
    }
  };

  const runAction = async (action: () => Promise<void>, successMessage?: string) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
      if (successMessage) setSuccess(successMessage);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Thao tác thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const uploadDocxVersion = async (file: File) => {
    if (!selected) return;
    await runAction(async () => {
      const formData = new FormData();
      formData.set("sourceDocx", file);
      const result = await apiRequest(
        `/api/document-registry/${encodeURIComponent(selected.id)}/docx-versions`,
        "POST",
        formData,
      );
      await loadDocument(selected.id);
      await Promise.all([loadList(), loadPendingDocxVersions()]);
      setQualityControlWarning(result.warning || "");
      if (!result.warning) setSuccess("Nội dung Word đạt ngưỡng tương đồng với bản gốc; đã lưu phiên bản mới và giữ nguyên bản gốc.");
    });
  };

  const reviewDocxVersion = async (versionId: string, decision: "approve" | "reject", reason: string) => {
    if (!selected) return;
    await runAction(async () => {
      await apiRequest(
        `/api/document-registry/${encodeURIComponent(selected.id)}/docx-versions/${encodeURIComponent(versionId)}/review`,
        "POST",
        { decision, reason },
      );
      await loadDocument(selected.id);
      await Promise.all([loadList(), loadPendingDocxVersions()]);
    }, decision === "approve"
      ? "QC đã duyệt; Word này trở thành bản gốc mới."
      : "QC đã từ chối; bản Word gốc hiện tại được giữ nguyên.");
  };

  const saveNewDocument = async (value: DocumentRegistryFormValue) => {
    setBusy(true);
    setEditorError("");
    setError("");
    try {
      const { sourceDocx, ...documentValues } = value;
      const metadata = {
        ...documentValues,
        responsibleUserId: value.responsibleUserId ? Number(value.responsibleUserId) : null,
      };
      let result;
      if (sourceDocx) {
        const formData = new FormData();
        formData.set("metadata", JSON.stringify(metadata));
        formData.set("sourceDocx", sourceDocx);
        result = await apiRequest("/api/document-registry/with-docx", "POST", formData);
      } else {
        result = await apiRequest("/api/document-registry", "POST", metadata);
      }
      setShowEditor(false);
      setSuccess(`Đã lưu và cấp số ${result.data.registrationNumber}.`);
      setQualityControlWarning(result.qualityControl?.warning || "");
      setPagination(current => ({ ...current, page: 1 }));
      if (result.data.id) await loadDocument(result.data.id);
      await Promise.all([loadList(), loadPendingDocxVersions()]);
    } catch (saveError) {
      setEditorError(saveError instanceof Error ? saveError.message : "Không thể lưu và cấp số văn bản.");
    } finally {
      setBusy(false);
    }
  };

  const downloadPreview = async (value: DocumentRegistryFormValue, format: "pdf" | "docx") => {
    setExporting(true);
    setError("");
    try {
      const record: RegistryDocument = {
        id: "preview",
        registrationNumber: null,
        numberingYear: null,
        typeName: types.find(type => type.id === value.typeId)?.name || "Văn bản",
        typeId: value.typeId,
        documentDate: value.documentDate,
        registeredAt: null,
        title: value.title || "Trích yếu / tên văn bản",
        caseId: value.caseId || null,
        customerName: value.customerName,
        branch: user?.branch || "",
        signerName: value.signerName,
        status: "DRAFT",
        notes: value.notes,
        content: value.content,
        fontSize: value.fontSize,
        pageSize: value.pageSize,
        pageOrientation: value.pageOrientation,
        pageMarginMm: value.pageMarginMm,
      };
      const blob = format === "pdf"
        ? await createDocumentRegistryOfficialPdfBlob(record, brandIdentity)
        : await createDocumentRegistryOfficialWordBlob(record, brandIdentity);
      downloadBlob(blob, `${fileSafeName(record.title)}-xem-truoc.${format}`);
      setSuccess(`Đã tải bản xem trước ${format.toUpperCase()}.`);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : `Không thể tạo tệp ${format.toUpperCase()}.`);
    } finally {
      setExporting(false);
    }
  };

  const exportOfficialDocument = async (format: "pdf" | "docx") => {
    if (!selected) return;
    if (brandLoading) return setError("Đang tải bộ nhận diện thương hiệu. Vui lòng thử xuất lại.");
    if (brandError) return setError(`Không thể xuất tài liệu khi chưa tải được bộ nhận diện thương hiệu: ${brandError}`);
    setExporting(true);
    setError("");
    try {
      const result = await apiRequest(`/api/document-registry/${encodeURIComponent(selected.id)}/export`, "POST", {
        format,
        kind: "official-document",
      });
      const record = result.data as RegistryDocument;
      const blob = format === "pdf"
        ? await createDocumentRegistryOfficialPdfBlob(record, brandIdentity)
        : await createDocumentRegistryOfficialWordBlob(record, brandIdentity);
      downloadBlob(blob, `${fileSafeName(record.registrationNumber || record.title)}.${format}`);
      setSuccess(`Đã tải toàn văn văn bản ${format.toUpperCase()}.`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : `Không thể tải văn bản ${format.toUpperCase()}.`);
    } finally {
      setExporting(false);
    }
  };

  const exportDocument = async (format: "pdf" | "docx", document = selected) => {
    if (!document) return;
    if (brandLoading) {
      setError("Đang tải bộ nhận diện thương hiệu. Vui lòng thử xuất lại.");
      return;
    }
    if (brandError) {
      setError(`Không thể xuất tài liệu khi chưa tải được bộ nhận diện thương hiệu: ${brandError}`);
      return;
    }
    setExporting(true);
    setError("");
    try {
      const result = await apiRequest(`/api/document-registry/${encodeURIComponent(document.id)}/export`, "POST", { format });
      const data = result.data as RegistryDocument;
      const exportRecord = {
        ...data,
        drafterName: userLabel(users.find(item => Number(item.id) === Number(data.createdById))),
        responsibleName: userLabel(users.find(item => Number(item.id) === Number(data.responsibleUserId))),
      };
      const filename = `${fileSafeName(data.registrationNumber || data.title)}.${format}`;
      const blob = format === "pdf"
        ? await createDocumentRegistryPdf(exportRecord, brandIdentity, result.exportedAt, result.exportedBy)
        : await createDocumentRegistryWordBlob(exportRecord, brandIdentity, result.exportedAt, result.exportedBy);
      downloadBlob(blob, filename);
      setSuccess(`Đã tạo trích lục ${format.toUpperCase()}.`);
      await loadDocument(data.id);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Không thể xuất trích lục văn bản.");
    } finally {
      setExporting(false);
    }
  };

  const downloadVerifiedSourcePdf = async () => {
    if (!selected) return;
    setExporting(true);
    setError("");
    try {
      const response = await fetchApi(`/api/document-registry/${encodeURIComponent(selected.id)}/source-pdf`);
      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json") ? await response.json() : null;
        throw new Error(payload?.error || `Không thể tải PDF văn bản gốc (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      downloadBlob(blob, `${fileSafeName(selected.registrationNumber || selected.title)}-ban-goc-qr.pdf`);
      setSuccess("Đã tải văn bản Word gốc dưới dạng PDF có mã QR xác thực.");
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Không thể tải PDF văn bản gốc.");
    } finally {
      setExporting(false);
    }
  };

  const exportList = async () => {
    if (brandLoading) return setError("Đang tải bộ nhận diện thương hiệu. Vui lòng thử xuất lại.");
    if (brandError) return setError(`Không thể xuất danh sách khi chưa tải được bộ nhận diện thương hiệu: ${brandError}`);
    setExporting(true);
    setError("");
    try {
      const bodyFilters = Object.fromEntries(Object.entries(filters).filter(([, value]) => value.trim()));
      const result = await apiRequest("/api/document-registry/export/list", "POST", { format: "pdf", filters: bodyFilters });
      const blob = await createDocumentRegistryListPdf(result.data || [], brandIdentity, result.exportedAt, result.exportedBy);
      downloadBlob(blob, `so-dang-ky-van-ban-${new Date().toISOString().slice(0, 10)}.pdf`);
      setSuccess("Đã xuất danh sách sổ đăng ký dạng PDF.");
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Không thể xuất danh sách văn bản.");
    } finally {
      setExporting(false);
    }
  };

  const submitEditRequest = async () => {
    if (!selected) return;
    await runAction(async () => {
      await apiRequest(`/api/document-registry/${encodeURIComponent(selected.id)}/edit-requests`, "POST", {
        reason: requestReason,
        fields: requestFields,
      });
      setRequestReason("");
      setRequestFields([]);
      await loadPendingRequests();
      await loadDocument(selected.id);
    }, "Đã gửi yêu cầu chỉnh sửa để cấp có thẩm quyền xem xét.");
  };

  const approveRequest = async () => {
    if (!reviewingRequest) return;
    const fields = parseArray(reviewingRequest.requestedFields);
    await runAction(async () => {
      await apiRequest(`/api/document-registry/${encodeURIComponent(reviewingRequest.documentId)}/edit-requests/${encodeURIComponent(reviewingRequest.id)}/approve`, "POST", { fields });
      setReviewingRequest(null);
      await loadPendingRequests();
    }, "Đã phê duyệt yêu cầu chỉnh sửa.");
  };

  const rejectRequest = async () => {
    if (!reviewingRequest) return;
    await runAction(async () => {
      await apiRequest(`/api/document-registry/${encodeURIComponent(reviewingRequest.documentId)}/edit-requests/${encodeURIComponent(reviewingRequest.id)}/reject`, "POST", { reason: reviewReason });
      setReviewingRequest(null);
      setReviewReason("");
      await loadPendingRequests();
    }, "Đã từ chối yêu cầu chỉnh sửa.");
  };

  const submitAuthorizedEdit = async () => {
    if (!selected || !editGrant?.id) return;
    const fields = parseArray(editGrant.approvedFields);
    const changes: Record<string, string | number | null> = {};
    for (const field of fields) {
      if (!authorizedDirtyFields.includes(field)) continue;
      if (!(field in authorizedValues)) continue;
      changes[field] = field === "responsibleUserId"
        ? (authorizedValues[field] ? Number(authorizedValues[field]) : null)
        : authorizedValues[field];
    }
    await runAction(async () => {
      await apiRequest(`/api/document-registry/${encodeURIComponent(selected.id)}/authorized-edit`, "PUT", {
        requestId: editGrant.id,
        changes,
      });
      setAuthorizedValues({});
      setAuthorizedDirtyFields([]);
      await loadDocument(selected.id);
      await loadList();
    }, "Đã cập nhật văn bản theo phạm vi được duyệt.");
  };

  const updateType = async (typeId: string, body: unknown, message: string, endpoint = "") => {
    await runAction(async () => {
      await apiRequest(`/api/document-registry/types/${encodeURIComponent(typeId)}${endpoint}`, endpoint ? "POST" : "PUT", body);
      await loadMetadata();
    }, message);
  };

  const createType = async (input: { id: string; name: string; code: string; group: string; description: string }) => {
    await runAction(async () => {
      await apiRequest("/api/document-registry/types", "POST", input);
      await loadMetadata();
    }, "Đã thêm loại văn bản; mã có thể dùng ngay khi cấp số.");
  };

  const canCreate = can("registerDocument");
  const canExport = can("exportDocumentRegistry");
  const canIssue = can("registerDocument");
  const canCancel = can("cancelRegisteredDocument");
  const canRequestEdit = can("requestDocumentEdit");
  const canApplyAuthorizedEdit = can("editAuthorizedDocument");
  const canEdit = canRequestEdit || canApplyAuthorizedEdit || can("approveDocumentEdit");
  const canManage = can("manageDocumentTypes");
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6" aria-labelledby="document-registry-title">
      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-[var(--color-primary)]/10 p-3 text-[var(--color-primary)]"><FileText size={22} aria-hidden="true" /></span>
          <div>
            <h1 id="document-registry-title" className="font-serif text-2xl font-bold text-[var(--color-primary)]">Sổ đăng ký văn bản</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Lưu văn bản để cấp số tự động theo năm; hậu tố ADL là Ánh Dương Law. Mọi chỉnh sửa sau khi đăng ký đều cần phê duyệt của cấp có thẩm quyền.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={16} /> Làm mới</button>
          {canExport && <button type="button" onClick={() => void exportList()} disabled={exporting || loading} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Download size={16} /> Xuất danh sách PDF</button>}
          {canManage && <button type="button" onClick={() => setShowManagement(value => !value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">{showManagement ? "Ẩn quản trị" : "Quản trị danh mục"}</button>}
          {canCreate && <button type="button" onClick={() => { setEditorError(""); setShowEditor(true); }} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"><FilePlus2 size={16} /> Thêm văn bản</button>}
        </div>
      </header>

      {brandError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>Không tải được nhận diện thương hiệu; chức năng xuất tài liệu sẽ tạm dừng để tránh tạo bản xuất sai nhận diện.</span>
          <button type="button" onClick={retryLoad} className="font-semibold underline">Thử tải lại</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {success && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</p>}
      {qualityControlWarning && <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><strong>Cảnh báo QC:</strong> {qualityControlWarning}</p>}

      {can("approveDocumentEdit") && pendingDocxVersions.length > 0 && (
        <section aria-labelledby="document-registry-pending-qc-title" className="rounded-lg border border-amber-300 bg-amber-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="document-registry-pending-qc-title" className="font-semibold text-amber-950">
              Word chờ QC ({pendingDocxVersions.length})
            </h2>
            <button type="button" onClick={() => void loadPendingDocxVersions()} className="text-sm font-semibold text-amber-900 underline">Làm mới hàng chờ</button>
          </div>
          <ul className="mt-3 divide-y divide-amber-200">
            {pendingDocxVersions.map(version => <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{version.registrationNumber} · {version.title}</p>
                <p className="mt-1 break-all text-sm text-slate-700">{version.fileName}</p>
                <p className="mt-1 text-xs text-slate-600">Tải lên bởi {version.uploadedByName} · Tương đồng toàn văn {Math.round(version.comparisonCoverage * 100)}%</p>
              </div>
              <button type="button" onClick={() => void loadDocument(version.documentId)} className="shrink-0 rounded-md border border-amber-700 px-3 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-100">
                Mở hồ sơ QC
              </button>
            </li>)}
          </ul>
        </section>
      )}

      {showManagement && canManage && (
        <DocumentRegistryManagement
          types={types}
          pendingRequests={pendingRequests}
          busy={busy}
          onUpdateType={(typeId, metadata) => void updateType(typeId, metadata, "Đã cập nhật thông tin loại văn bản.")}
          onSetTypeActive={(typeId, isActive) => void updateType(
            typeId,
            { isActive },
            isActive ? "Đã kích hoạt lại loại văn bản." : "Đã ngừng sử dụng loại văn bản.",
          )}
          onCreateType={input => void createType(input)}
          onRetireType={typeId => void updateType(typeId, { isActive: false }, "Đã ngừng sử dụng loại văn bản.")}
          onReviewRequest={request => { setReviewingRequest(request); setReviewReason(""); }}
        />
      )}

      <DocumentRegistryList
        documents={documents}
        types={types}
        users={users}
        filters={filters}
        searchInput={searchInput}
        pagination={pagination}
        loading={loading}
        statusLabels={STATUS_LABELS}
        canEdit={canEdit}
        canCancel={canCancel}
        onSearchChange={setSearchInput}
        onFilterChange={(key, value) => {
          setFilters(current => ({ ...current, [key]: value }));
          setPagination(current => ({ ...current, page: 1 }));
        }}
        onPageChange={page => setPagination(current => ({ ...current, page }))}
        onSelect={id => void loadDocument(id)}
        onEdit={id => void loadDocument(id)}
        onCancel={document => {
          setSelected(document);
          setCancelReason("");
          setShowCancel(true);
        }}
        onCreateDocument={() => { setEditorError(""); setShowEditor(true); }}
      />

      {selected && (
        <DocumentRegistryDetailPanel
          document={selected}
          history={history}
          statusLabel={STATUS_LABELS[selected.status] || selected.status}
          canExport={canExport}
          canIssue={canIssue}
          canCancel={canCancel}
          canRequestEdit={canRequestEdit}
          canApplyAuthorizedEdit={canApplyAuthorizedEdit}
          exporting={exporting}
          busy={busy}
          editGrant={editGrant}
          users={users}
          requestReason={requestReason}
          requestFields={requestFields}
          authorizedValues={authorizedValues}
          authorizedDirtyFields={authorizedDirtyFields}
          docxVersions={docxVersions}
          canUploadDocx={can("requestDocumentEdit")}
          canReviewDocx={can("approveDocumentEdit")}
          onUploadDocx={file => void uploadDocxVersion(file)}
          onReviewDocx={(versionId, decision, reason) => void reviewDocxVersion(versionId, decision, reason)}
          onClose={() => { setSelected(null); setHistory([]); setDocxVersions([]); setEditGrant(null); }}
          onExport={format => void exportDocument(format)}
          onExportOfficialDocument={format => void exportOfficialDocument(format)}
          onDownloadSourcePdf={() => void downloadVerifiedSourcePdf()}
          onDownloadSourceWord={() => void downloadSourceWord()}
          onIssue={() => void runAction(async () => {
            await apiRequest(`/api/document-registry/${selected.id}/issue`, "POST", {});
            await loadDocument(selected.id);
            await loadList();
          }, "Đã ghi nhận phát hành văn bản.")}
          onCancel={() => { setCancelReason(""); setShowCancel(true); }}
          onRefresh={() => void loadDocument(selected.id)}
          onRequestReasonChange={setRequestReason}
          onToggleRequestField={(field, checked) => setRequestFields(current => checked ? [...current, field] : current.filter(item => item !== field))}
          onSubmitRequest={() => void submitEditRequest()}
          onAuthorizedValueChange={(field, value) => {
            setAuthorizedValues(current => ({ ...current, [field]: value }));
            setAuthorizedDirtyFields(current => current.includes(field) ? current : [...current, field]);
          }}
          onSubmitAuthorizedEdit={() => void submitAuthorizedEdit()}
        />
      )}

      {showEditor && (
        <DocumentRegistryEditor
          types={types}
          records={records}
          users={users}
          saving={busy}
          error={editorError}
          brandIdentity={brandIdentity}
          onSave={value => void saveNewDocument(value)}
          onDownloadPreview={(value, format) => void downloadPreview(value, format)}
          exporting={exporting}
          onCancel={() => setShowEditor(false)}
        />
      )}

      {showCancel && selected && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="document-registry-cancel-title" className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h2 id="document-registry-cancel-title" className="font-serif text-lg font-bold text-rose-800">Hủy văn bản đã cấp số</h2>
            <p className="mt-2 text-sm text-slate-600">Số đã cấp sẽ không được tái sử dụng. Hủy không thể hoàn tác.</p>
            <textarea autoFocus rows={3} maxLength={1000} value={cancelReason} onChange={event => setCancelReason(event.target.value)} placeholder="Nhập lý do hủy (bắt buộc)" className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setShowCancel(false)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">Đóng</button><button type="button" disabled={busy || !cancelReason.trim()} onClick={() => void runAction(async () => { await apiRequest(`/api/document-registry/${selected.id}/cancel`, "POST", { reason: cancelReason }); setShowCancel(false); await loadDocument(selected.id); await loadList(); }, "Đã hủy văn bản; số đã cấp được giữ nguyên.")} className="rounded-md bg-rose-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Xác nhận hủy</button></div>
          </section>
        </div>
      )}

      {reviewingRequest && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="document-registry-review-title" className="w-full max-w-lg rounded-lg bg-white p-5 shadow-xl">
            <h2 id="document-registry-review-title" className="font-serif text-lg font-bold text-[var(--color-primary)]">Xem xét yêu cầu chỉnh sửa</h2>
            <p className="mt-2 text-sm font-semibold text-slate-800">{reviewingRequest.registrationNumber} · {reviewingRequest.title}</p>
            <p className="mt-1 text-sm text-slate-600">Người yêu cầu: {reviewingRequest.requesterName}</p>
            <p className="mt-2 rounded-md bg-slate-50 p-3 text-sm text-slate-700">{reviewingRequest.reason}</p>
            <ul className="my-3 list-inside list-disc text-sm text-slate-700">{parseArray(reviewingRequest.requestedFields).map(field => <li key={field}>{DOCUMENT_REGISTRY_EDITABLE_FIELDS.find(([key]) => key === field)?.[1] || field}</li>)}</ul>
            <label className="block space-y-1 text-sm text-slate-700"><span>Lý do từ chối (chỉ bắt buộc khi từ chối)</span><textarea rows={2} maxLength={1000} value={reviewReason} onChange={event => setReviewReason(event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" /></label>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setReviewingRequest(null)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">Đóng</button>
              <button type="button" disabled={busy || !reviewReason.trim()} onClick={() => void rejectRequest()} className="rounded-md border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Từ chối</button>
              <button type="button" disabled={busy || parseArray(reviewingRequest.requestedFields).length === 0} onClick={() => void approveRequest()} className="rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Phê duyệt toàn bộ trường</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
