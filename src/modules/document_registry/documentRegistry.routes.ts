import { Router } from "express";
import multer from "multer";
import {
  auth,
  checkResourceAccess,
  getDataScope,
  getAccountType,
} from "../../middleware/auth";
import db from "../../db/database";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { mapRoleToDb } from "../../utils/role";
import { createDocumentRegistryService, DocumentRegistryError, type DocumentRegistryInput } from "./documentRegistry.service";
import { convertDocxToVerifiedPdf, DocumentRegistryFileError, validateDocxUpload } from "./documentRegistryFiles";
import { extractDocxText } from "../../utils/docxText";
import { compareDocumentText } from "./documentRegistryQuality";

const router = Router();
const service = createDocumentRegistryService(db);
const docxUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 1, fieldSize: 64 * 1024 },
});
const permissionColumns: Record<string, string> = {
  read: "readDocumentRegistry",
  createDraft: "createDocumentRegistryDraft",
  register: "registerDocument",
  export: "exportDocumentRegistry",
  manageTypes: "manageDocumentTypes",
  requestEdit: "requestDocumentEdit",
  approveEdit: "approveDocumentEdit",
  editAuthorized: "editAuthorizedDocument",
  cancel: "cancelRegisteredDocument",
};

type RegistryUser = {
  id: number;
  username: string;
  name: string;
  role: string;
  branch: string;
  account_type: string;
};

function requireRegistryPermission(action: keyof typeof permissionColumns | Array<keyof typeof permissionColumns>) {
  return (req: any, res: any, next: any) => auth(req, res, () => {
    try {
      const userId = Number(req.user?.id);
      const user = Number.isSafeInteger(userId)
        ? db.prepare("SELECT id, username, name, role, branch, account_type FROM users WHERE id = ?").get(userId) as RegistryUser | undefined
        : undefined;
      if (!user) return res.status(401).json({ success: false, error: "Không thể xác minh tài khoản." });
      if (getAccountType(user) !== "INTERNAL") return res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được sử dụng sổ đăng ký." });

      const role = mapRoleToDb(user.role);
      const actions = Array.isArray(action) ? action : [action];
      const permissionKeys = actions.map(item => permissionColumns[item]);
      const permissions = db.prepare(`SELECT ${[...permissionKeys, "viewAllRecords"].join(", ")} FROM role_permissions WHERE role = ?`).get(role) as any;
      const privileged = role === "admin" || role === "director";
      if (!privileged && !permissionKeys.some(permissionKey => permissions?.[permissionKey])) {
        return res.status(403).json({ success: false, error: "Bạn không có quyền thực hiện thao tác này." });
      }
      req.registryUser = user;
      req.registryActor = {
        id: user.id,
        username: user.username || String(user.id),
        name: user.name || user.username || String(user.id),
        branch: user.branch || "",
      };
      req.registryRole = role;
      req.registryPermissions = permissions || {};
      next();
    } catch (error) {
      console.error("[DocumentRegistry] Failed to verify user permission:", error);
      res.status(503).json({ success: false, error: "Không thể xác minh quyền truy cập sổ đăng ký." });
    }
  });
}

function hasCase(caseId: string): boolean {
  if (SystemDataAccess.getRecordById(caseId)) return true;
  return Boolean(db.prepare("SELECT id FROM erp_records WHERE id = ?").get(caseId));
}

function canReadDocument(user: RegistryUser, role: string, permissions: any, document: any): boolean {
  if (document.caseId) {
    return hasCase(String(document.caseId))
      && checkResourceAccess(user, "record", String(document.caseId));
  }
  if (role === "admin" || role === "director" || permissions?.viewAllRecords) return true;
  const scope = getDataScope(user);
  if (scope === "BRANCH") {
    return Boolean(user.branch && document.branch && user.branch === document.branch);
  }
  return Number(document.createdById) === user.id || Number(document.responsibleUserId) === user.id;
}

function canReadCase(user: RegistryUser, caseId: string): boolean {
  return hasCase(caseId) && checkResourceAccess(user, "record", caseId);
}

function sendError(res: any, error: unknown, context: string) {
  if (error && typeof error === "object" && "code" in error && String((error as any).code).startsWith("SQLITE_CONSTRAINT")) {
    return res.status(409).json({ success: false, error: "Dữ liệu xung đột với một bản ghi hiện có." });
  }
  if (error instanceof Error && Number.isInteger((error as any).status)) {
    return res.status((error as any).status).json({ success: false, error: error.message });
  }
  if (error instanceof DocumentRegistryError || error instanceof RangeError) {
    if (/không tìm thấy/i.test(error.message)) return res.status(404).json({ success: false, error: error.message });
    return res.status(400).json({ success: false, error: error.message });
  }
  console.error(`[DocumentRegistry] ${context} failed:`, error);
  return res.status(500).json({ success: false, error: "Không thể hoàn tất thao tác sổ đăng ký." });
}

function singleDocxUpload(req: any, res: any, next: any) {
  docxUpload.single("sourceDocx")(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({ success: false, error: "Tải lên một tệp DOCX tối đa 15 MB." });
    }
    return sendError(res, error, "upload source document");
  });
}

function assertCaseAccess(req: any, caseId: unknown) {
  const normalizedId = String(caseId || "").trim();
  if (!normalizedId) return null;
  if (!canReadCase(req.registryUser, normalizedId)) {
    const error = new Error("Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập.");
    (error as any).status = 403;
    throw error;
  }
  return normalizedId;
}

function assertAttachmentsBelongToCase(caseId: string | null, attachmentIds: unknown): string[] {
  if (attachmentIds === undefined) return [];
  if (!Array.isArray(attachmentIds) || attachmentIds.length > 30) {
    const error = new Error("Danh sách tệp đính kèm không hợp lệ.");
    (error as any).status = 400;
    throw error;
  }
  const ids = Array.from(new Set(attachmentIds.map(id => String(id).trim()).filter(Boolean)));
  if (ids.length && !caseId) {
    const error = new Error("Chỉ có thể liên kết tệp qua hồ sơ đã được kiểm tra quyền truy cập.");
    (error as any).status = 400;
    throw error;
  }
  for (const id of ids) {
    const file = db.prepare(`
      SELECT id FROM files
      WHERE id = ? AND case_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
    `).get(id, caseId);
    if (!file) {
      const error = new Error("Tệp đính kèm không thuộc hồ sơ đã chọn hoặc không còn khả dụng.");
      (error as any).status = 400;
      throw error;
    }
  }
  return ids;
}

function assertDocumentAccess(req: any, document: any): boolean {
  return Boolean(document && canReadDocument(req.registryUser, req.registryRole, req.registryPermissions, document));
}

router.get("/types", requireRegistryPermission("read"), (req: any, res: any) => {
  try {
    const canManage = req.registryRole === "admin" || req.registryRole === "director"
      || Boolean(req.registryPermissions.manageDocumentTypes);
    res.json({ success: true, data: service.getTypes(canManage) });
  } catch (error) {
    sendError(res, error, "load types");
  }
});

router.post("/types", requireRegistryPermission("manageTypes"), (req: any, res: any) => {
  try {
    const result = service.createType(req.registryActor, req.body || {});
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "create type");
  }
});

router.put("/types/:id", requireRegistryPermission("manageTypes"), (req: any, res: any) => {
  try {
    const result = service.updateType(req.params.id, req.registryActor, req.body || {});
    res.json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "update type");
  }
});

router.post("/types/:id/approve-code", requireRegistryPermission("manageTypes"), (req: any, res: any) => {
  try {
    const result = service.approveTypeCode(req.params.id, req.body?.code, req.registryActor);
    res.json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "approve type code");
  }
});

router.get("/policy", requireRegistryPermission("read"), (_req: any, res: any) => {
  res.json({ success: true, data: service.getNumberingPolicy() });
});

router.post("/policy/approve", requireRegistryPermission("manageTypes"), (req: any, res: any) => {
  try {
    const policy = service.approveNumberingPolicy(req.registryActor);
    res.json({ success: true, data: policy });
  } catch (error) {
    sendError(res, error, "approve numbering policy");
  }
});

router.get("/edit-requests", requireRegistryPermission("approveEdit"), (req: any, res: any) => {
  try {
    const status = String(req.query.status || "PENDING");
    if (!["PENDING", "APPROVED", "REJECTED", "CONSUMED", "EXPIRED"].includes(status)) {
      return res.status(400).json({ success: false, error: "Trạng thái yêu cầu không hợp lệ." });
    }
    const rows = service.getEditRequests(status) as any[];
    const accessible = rows.filter(row => {
      const document = service.getDocument(row.documentId);
      return assertDocumentAccess(req, document);
    });
    res.json({ success: true, data: accessible });
  } catch (error) {
    sendError(res, error, "load edit requests");
  }
});

router.post("/drafts", requireRegistryPermission("createDraft"), (req: any, res: any) => {
  try {
    const caseId = assertCaseAccess(req, req.body?.caseId);
    const attachmentIds = assertAttachmentsBelongToCase(caseId, req.body?.attachmentIds);
    const result = service.createDraft(req.registryActor, { ...req.body, caseId, attachmentIds, branch: req.registryActor.branch });
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "create draft");
  }
});

router.post("/", requireRegistryPermission("register"), (req: any, res: any) => {
  try {
    const caseId = assertCaseAccess(req, req.body?.caseId);
    const attachmentIds = assertAttachmentsBelongToCase(caseId, req.body?.attachmentIds);
    const result = service.createRegistered(
      req.registryActor,
      { ...req.body, caseId, attachmentIds, branch: req.registryActor.branch },
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "create and register document");
  }
});

router.post("/with-docx", requireRegistryPermission("register"), singleDocxUpload, async (req: any, res: any) => {
  try {
    if (!req.file?.buffer || typeof req.body?.metadata !== "string" || req.body.metadata.length > 64 * 1024) {
      return res.status(400).json({ success: false, error: "Cần tải lên một tệp DOCX và thông tin văn bản hợp lệ." });
    }
    let metadata: Record<string, unknown>;
    try {
      const parsed = JSON.parse(req.body.metadata);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid metadata");
      metadata = parsed;
    } catch {
      return res.status(400).json({ success: false, error: "Thông tin văn bản gửi kèm không hợp lệ." });
    }
    const validatedFile = validateDocxUpload(req.file.originalname, req.file.mimetype, req.file.buffer);
    const caseId = assertCaseAccess(req, metadata.caseId);
    const attachmentIds = assertAttachmentsBelongToCase(caseId, metadata.attachmentIds);
    const input: DocumentRegistryInput = {
      typeId: String(metadata.typeId || ""),
      documentDate: String(metadata.documentDate || ""),
      title: String(metadata.title || ""),
      caseId: caseId ?? undefined,
      customerName: String(metadata.customerName || ""),
      responsibleUserId: metadata.responsibleUserId === null || metadata.responsibleUserId === ""
        ? null
        : Number(metadata.responsibleUserId),
      signerName: String(metadata.signerName || ""),
      attachmentIds,
      branch: req.registryActor.branch ?? undefined,
      notes: String(metadata.notes || ""),
      content: String(metadata.content || ""),
      fontSize: metadata.fontSize === undefined ? undefined : Number(metadata.fontSize),
      pageSize: metadata.pageSize as "A4" | "LETTER" | undefined,
      pageOrientation: metadata.pageOrientation as "portrait" | "landscape" | undefined,
      pageMarginMm: metadata.pageMarginMm === undefined ? undefined : Number(metadata.pageMarginMm),
    };
    let documentText: string;
    try {
      documentText = await extractDocxText(req.file.buffer);
    } catch (error) {
      console.error("[DocumentRegistry] Failed to extract initial DOCX text:", error);
      throw new DocumentRegistryFileError("Không thể đọc nội dung Word để đối chiếu QC; chưa cấp số văn bản.", 422);
    }
    if (!documentText.trim()) {
      throw new DocumentRegistryFileError("Tệp Word gốc không có nội dung văn bản để đối chiếu; chưa cấp số văn bản.", 422);
    }
    input.sourceDocx = {
      bytes: req.file.buffer,
      filename: validatedFile.filename,
      sha256: validatedFile.sha256,
    };
    const result = service.createRegistered(req.registryActor, input);
    res.status(201).json({
      success: true,
      data: service.getDocument(result.id),
      qualityControl: {
        status: "ORIGINAL",
        coverage: 1,
        missingKeywords: [],
        warning: null,
      },
    });
  } catch (error) {
    sendError(res, error, "create and register DOCX document");
  }
});

router.post("/:id/docx-versions", requireRegistryPermission("requestEdit"), singleDocxUpload, async (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    if (!req.file?.buffer) return res.status(400).json({ success: false, error: "Vui lòng chọn một tệp Word .docx." });
    const file = validateDocxUpload(req.file.originalname, req.file.mimetype, req.file.buffer);
    let documentText: string;
    try {
      documentText = await extractDocxText(req.file.buffer);
    } catch (error) {
      console.error("[DocumentRegistry] Failed to extract uploaded DOCX text:", error);
      throw new DocumentRegistryFileError("Không thể đọc nội dung Word để đối chiếu QC.", 422);
    }
    const comparisonSource = service.getComparisonSource(document.id);
    if (!comparisonSource) throw new DocumentRegistryError("Không tìm thấy bản gốc đã đăng ký.");
    let registeredText = comparisonSource.registeredText;
    if (comparisonSource.sourceDocx) {
      try {
        registeredText = await extractDocxText(comparisonSource.sourceDocx);
      } catch (error) {
        console.error("[DocumentRegistry] Failed to extract registered original DOCX text:", error);
        throw new DocumentRegistryFileError("Không thể đọc bản Word gốc đã đăng ký để đối chiếu; chưa lưu tệp mới.", 422);
      }
    }
    const comparison = compareDocumentText(registeredText, documentText);
    const version = service.submitDocxVersion(req.params.id, req.registryActor, {
      bytes: req.file.buffer,
      filename: file.filename,
      sha256: file.sha256,
    }, comparison);
    return res.status(201).json({
      success: true,
      data: version,
      warning: version.status === "PENDING_QC"
        ? "CẢNH BÁO QC: Mức tương đồng toàn văn dưới 90% với bản gốc đã đăng ký. Tệp mới đang chờ cấp có thẩm quyền duyệt; bản gốc hiện tại chưa bị thay đổi."
        : null,
    });
  } catch (error) {
    return sendError(res, error, "upload document Word version");
  }
});

router.get("/:id/docx-versions", requireRegistryPermission("read"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    return res.json({ success: true, data: service.getDocxVersions(req.params.id) });
  } catch (error) {
    return sendError(res, error, "load Word versions");
  }
});

router.get("/qc/pending", requireRegistryPermission("approveEdit"), (req: any, res: any) => {
  try {
    const rows = service.getPendingDocxVersions();
    const accessible = rows.filter(row => assertDocumentAccess(req, service.getDocument(row.documentId)));
    return res.json({ success: true, data: accessible });
  } catch (error) {
    return sendError(res, error, "load pending Word QC queue");
  }
});

router.post("/:id/docx-versions/:versionId/review", requireRegistryPermission("approveEdit"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    const decision = req.body?.decision;
    if (decision !== "approve" && decision !== "reject") {
      return res.status(400).json({ success: false, error: "Quyết định QC không hợp lệ." });
    }
    const version = service.reviewDocxVersion(
      req.params.id,
      req.params.versionId,
      req.registryActor,
      decision,
      req.body?.reason,
    );
    return res.json({ success: true, data: version });
  } catch (error) {
    return sendError(res, error, "review Word version QC");
  }
});

router.get("/verify/:id", requireRegistryPermission("read"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  return res.json({
    success: true,
    data: {
      registrationNumber: document.registrationNumber,
      title: document.title,
      typeName: document.typeName,
      documentDate: document.documentDate,
      registeredAt: document.registeredAt,
      status: document.status,
      hasSourceDocument: Boolean(document.hasSourceDocx),
    },
  });
});

router.get("/:id/source-pdf", requireRegistryPermission("export"), async (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    const source = db.prepare(`
      SELECT source_docx AS sourceDocx
      FROM document_registry
      WHERE id = ? AND source_docx IS NOT NULL
    `).get(document.id) as { sourceDocx: Uint8Array } | undefined;
    if (!source?.sourceDocx) return res.status(404).json({ success: false, error: "Văn bản này không có tệp Word gốc." });
    const configuredBaseUrl = process.env.DOCUMENT_REGISTRY_VERIFY_BASE_URL
      || (process.env.NODE_ENV === "production" ? "" : `http://localhost:${process.env.PORT || 3000}`);
    if (!configuredBaseUrl) {
      throw new DocumentRegistryFileError("Cần cấu hình DOCUMENT_REGISTRY_VERIFY_BASE_URL để tạo liên kết QR.", 503);
    }
    let baseUrl: URL;
    try {
      baseUrl = new URL(configuredBaseUrl);
      if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) throw new Error();
    } catch {
      throw new DocumentRegistryFileError("Cấu hình địa chỉ xác thực QR không hợp lệ.", 503);
    }
    const verificationUrl = new URL(
      `/api/document-registry/verify/${encodeURIComponent(document.id)}`,
      baseUrl,
    ).toString();
    const pdf = await convertDocxToVerifiedPdf(Buffer.from(source.sourceDocx), verificationUrl);
    service.recordExport(req.registryActor, document.id, "pdf", { source: "uploaded-docx", verificationQr: true });
    const filename = `${String(document.registrationNumber || "van-ban").replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`;
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.send(pdf);
  } catch (error) {
    return sendError(res, error, "convert DOCX to verified PDF");
  }
});

router.get("/:id/source-docx", requireRegistryPermission("export"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    const source = db.prepare(`
      SELECT source_docx AS sourceDocx, source_docx_name AS fileName
      FROM document_registry
      WHERE id = ? AND source_docx IS NOT NULL
    `).get(document.id) as { sourceDocx: Uint8Array; fileName: string } | undefined;
    if (!source?.sourceDocx) return res.status(404).json({ success: false, error: "Văn bản này không có tệp Word gốc." });
    service.recordExport(req.registryActor, document.id, "docx", { source: "uploaded-docx" });
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${String(source.fileName || "van-ban.docx").replace(/["\\\r\n]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.send(Buffer.from(source.sourceDocx));
  } catch (error) {
    return sendError(res, error, "download original DOCX");
  }
});

router.get("/cases/:caseId", requireRegistryPermission("read"), (req: any, res: any) => {
  if (!canReadCase(req.registryUser, req.params.caseId)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập." });
  }
  try {
    const documents = service.listDocuments({ caseId: req.params.caseId });
    res.json({ success: true, data: documents });
  } catch (error) {
    sendError(res, error, "load case documents");
  }
});

router.get("/", requireRegistryPermission("read"), (req: any, res: any) => {
  try {
    const page = Math.max(1, Math.min(100000, Number.parseInt(String(req.query.page || "1"), 10) || 1));
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(String(req.query.pageSize || "25"), 10) || 25));
    const year = req.query.year ? Number.parseInt(String(req.query.year), 10) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1900 || year > 9999)) {
      return res.status(400).json({ success: false, error: "Năm lọc không hợp lệ." });
    }
    const allRows = service.listDocuments({
      query: String(req.query.query || "").trim().slice(0, 160),
      year,
      typeId: String(req.query.typeId || "").trim() || undefined,
      status: String(req.query.status || "").trim() || undefined,
      dateFrom: String(req.query.dateFrom || "").trim() || undefined,
      dateTo: String(req.query.dateTo || "").trim() || undefined,
    });
    const accessible = allRows.filter(row => assertDocumentAccess(req, row));
    const start = (page - 1) * pageSize;
    res.json({
      success: true,
      data: accessible.slice(start, start + pageSize),
      pagination: { page, pageSize, total: accessible.length, totalPages: Math.ceil(accessible.length / pageSize) },
    });
  } catch (error) {
    sendError(res, error, "list documents");
  }
});

router.get("/:id", requireRegistryPermission("read"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  res.json({ success: true, data: document });
});

router.get("/:id/history", requireRegistryPermission("read"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) {
    return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  }
  try {
    res.json({ success: true, data: service.getHistory(req.params.id) });
  } catch (error) {
    sendError(res, error, "load history");
  }
});

router.put("/:id/draft", requireRegistryPermission("createDraft"), (req: any, res: any) => {
  try {
    const caseId = assertCaseAccess(req, req.body?.caseId);
    const attachmentIds = assertAttachmentsBelongToCase(caseId, req.body?.attachmentIds);
    const result = service.updateDraft(req.params.id, req.registryActor, { ...req.body, caseId, attachmentIds, branch: req.registryActor.branch });
    res.json({ success: true, data: result });
  } catch (error) {
    sendError(res, error, "update draft");
  }
});

router.post("/:id/register", requireRegistryPermission("register"), (req: any, res: any) => {
  try {
    const document = service.getDocument(req.params.id);
    if (!document || !assertDocumentAccess(req, document)) {
      return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
    }
    res.json({ success: true, data: service.register(req.params.id, req.registryActor) });
  } catch (error) {
    sendError(res, error, "register draft");
  }
});

router.post("/:id/issue", requireRegistryPermission("register"), (req: any, res: any) => {
  try {
    const document = service.getDocument(req.params.id);
    if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
    res.json({ success: true, data: service.issue(req.params.id, req.registryActor) });
  } catch (error) {
    sendError(res, error, "issue document");
  }
});

router.post("/:id/cancel", requireRegistryPermission("cancel"), (req: any, res: any) => {
  try {
    const document = service.getDocument(req.params.id);
    if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
    res.json({ success: true, data: service.cancel(req.params.id, req.registryActor, req.body?.reason) });
  } catch (error) {
    sendError(res, error, "cancel document");
  }
});

router.post("/:id/edit-requests", requireRegistryPermission("requestEdit"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  try {
    const request = service.requestEdit(req.params.id, req.registryActor, req.body?.reason, req.body?.fields, req.body?.proposedValues);
    res.status(201).json({ success: true, data: request });
  } catch (error) {
    sendError(res, error, "request document edit");
  }
});

router.get("/:id/edit-grant", requireRegistryPermission(["requestEdit", "approveEdit", "editAuthorized"]), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  try {
    res.json({ success: true, data: service.getActiveEditGrant(req.params.id, req.registryActor.id) || null });
  } catch (error) {
    sendError(res, error, "load edit grant");
  }
});

router.post("/:id/edit-requests/:requestId/approve", requireRegistryPermission("approveEdit"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  try {
    res.json({ success: true, data: service.approveEdit(req.params.requestId, req.registryActor, req.body?.fields) });
  } catch (error) {
    sendError(res, error, "approve edit request");
  }
});

router.post("/:id/edit-requests/:requestId/reject", requireRegistryPermission("approveEdit"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  try {
    service.rejectEdit(req.params.requestId, req.registryActor, req.body?.reason);
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, "reject edit request");
  }
});

router.put("/:id/authorized-edit", requireRegistryPermission("editAuthorized"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  try {
    res.json({
      success: true,
      data: service.applyAuthorizedEdit(req.params.id, String(req.body?.requestId || ""), req.registryActor, req.body?.changes || {}),
    });
  } catch (error) {
    sendError(res, error, "apply authorized edit");
  }
});

router.post("/:id/export", requireRegistryPermission("export"), (req: any, res: any) => {
  const document = service.getDocument(req.params.id);
  if (!document || !assertDocumentAccess(req, document)) return res.status(404).json({ success: false, error: "Không tìm thấy văn bản hoặc bạn không có quyền truy cập." });
  const format = String(req.body?.format || "").toLowerCase();
  if (!["docx", "pdf"].includes(format)) return res.status(400).json({ success: false, error: "Định dạng xuất không hợp lệ." });
  try {
    const exportKind = req.body?.kind === "official-document" ? "official-document" : "registry-extract";
    service.recordExport(req.registryActor, req.params.id, format, { kind: exportKind });
    res.json({ success: true, data: document, exportedAt: new Date().toISOString(), exportedBy: req.registryActor.name });
  } catch (error) {
    sendError(res, error, "export document");
  }
});

router.post("/export/list", requireRegistryPermission("export"), (req: any, res: any) => {
  try {
    const filters = req.body?.filters || {};
    const format = String(req.body?.format || "pdf").toLowerCase();
    if (!["docx", "pdf"].includes(format)) return res.status(400).json({ success: false, error: "Định dạng xuất không hợp lệ." });
    const rows = service.listDocuments(filters).filter(row => assertDocumentAccess(req, row));
    if (rows.length > 1000) {
      return res.status(413).json({
        success: false,
        error: "Danh sách vượt quá giới hạn 1.000 văn bản. Vui lòng thu hẹp bộ lọc trước khi xuất.",
      });
    }
    service.recordExport(req.registryActor, "register-list", format, { count: rows.length, filters });
    res.json({ success: true, data: rows, exportedAt: new Date().toISOString(), exportedBy: req.registryActor.name });
  } catch (error) {
    sendError(res, error, "export register");
  }
});

export default router;
