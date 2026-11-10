import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  formatDocumentNumber,
  getNumberingYear,
  normalizeDocumentTypeCode,
  type DocumentRegistryStatus,
} from "./documentRegistryDomain";

export type DocumentRegistryActor = {
  id: number;
  username: string;
  name: string;
  branch?: string;
};

type DocumentRegistryRecord = {
  id: string;
  registrationNumber: string | null;
  sequenceNumber: number | null;
  numberingYear: number | null;
  typeId: string;
  typeName: string;
  typeCode: string | null;
  documentDate: string;
  registeredAt: string | null;
  registeredById: number | null;
  title: string;
  caseId: string | null;
  customerName: string;
  branch: string;
  drafterId: number;
  responsibleUserId: number | null;
  signerName: string;
  status: DocumentRegistryStatus;
  attachmentIds: string;
  notes: string;
  content: string;
  fontSize: number;
  pageSize: "A4" | "LETTER";
  pageOrientation: "portrait" | "landscape";
  pageMarginMm: number;
  sourceDocxName: string | null;
  hasSourceDocx: number;
  cancellationReason: string | null;
  cancelledById: number | null;
  cancelledAt: string | null;
  createdById: number;
  createdAt: string;
  updatedById: number;
  updatedAt: string;
};

type DocumentRegistryEditRequest = {
  id: string;
  documentId: string;
  requesterId: number;
  reason: string;
  requestedFields: string;
  proposedValues: string;
  status: string;
  createdAt: string;
};

type DocxVersionInput = {
  bytes: Uint8Array;
  filename: string;
  sha256: string;
};

type DocxVersionComparison = {
  matches: boolean;
  coverage: number;
  comparedKeywords: string[];
  missingKeywords: string[];
};

type DocxVersionRecord = {
  id: string;
  documentId: string;
  fileName: string;
  fileSha256: string;
  comparisonCoverage: number;
  comparedKeywords: string;
  missingKeywords: string;
  status: "MATCHED" | "PENDING_QC" | "QC_APPROVED" | "QC_REJECTED";
  uploadedById: number;
  uploadedByName: string;
  uploadedAt: string;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  reviewReason: string;
};

export type DocumentRegistryInput = {
  typeId: string;
  documentDate: string;
  title: string;
  caseId?: string;
  customerName?: string;
  branch?: string;
  responsibleUserId?: number | null;
  signerName?: string;
  attachmentIds?: string[];
  notes?: string;
  content?: string;
  fontSize?: number;
  pageSize?: "A4" | "LETTER";
  pageOrientation?: "portrait" | "landscape";
  pageMarginMm?: number;
  sourceDocx?: { bytes: Uint8Array; filename: string; sha256: string };
};

export class DocumentRegistryError extends Error {}

const EDITABLE_FIELDS = new Set([
  "title",
  "documentDate",
  "customerName",
  "responsibleUserId",
  "signerName",
  "notes",
  "content",
]);

const FIELD_COLUMNS: Record<string, string> = {
  title: "title",
  documentDate: "document_date",
  customerName: "customer_name",
  responsibleUserId: "responsible_user_id",
  signerName: "signer_name",
  notes: "notes",
  content: "content",
};

const DOCUMENT_COLUMNS = `
  SELECT d.id, d.registration_number AS registrationNumber,
         d.sequence_number AS sequenceNumber, d.numbering_year AS numberingYear,
         d.type_id AS typeId, t.name AS typeName, d.type_code_snapshot AS typeCode,
         d.document_date AS documentDate, d.registered_at AS registeredAt,
         d.registered_by_id AS registeredById, d.title, d.case_id AS caseId,
         d.customer_name AS customerName, d.branch, d.drafter_id AS drafterId,
         d.responsible_user_id AS responsibleUserId, d.signer_name AS signerName,
         d.status, d.attachment_ids AS attachmentIds, d.notes, d.content,
         d.font_size AS fontSize, d.page_size AS pageSize,
         d.page_orientation AS pageOrientation, d.page_margin_mm AS pageMarginMm,
         d.source_docx_name AS sourceDocxName, (d.source_docx IS NOT NULL) AS hasSourceDocx,
         d.cancellation_reason AS cancellationReason, d.cancelled_by_id AS cancelledById,
         d.cancelled_at AS cancelledAt, d.created_by_id AS createdById,
         d.created_at AS createdAt, d.updated_by_id AS updatedById, d.updated_at AS updatedAt
  FROM document_registry d
  JOIN document_registry_types t ON t.id = d.type_id
`;

function normalizedInput(input: DocumentRegistryInput) {
  const typeId = String(input.typeId || "").trim();
  const documentDate = String(input.documentDate || "").trim();
  const title = String(input.title || "").trim();
  if (!typeId) throw new DocumentRegistryError("Vui lòng chọn loại văn bản.");
  const parsedDocumentDate = new Date(`${documentDate}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(documentDate)
    || Number.isNaN(parsedDocumentDate.getTime())
    || parsedDocumentDate.toISOString().slice(0, 10) !== documentDate) {
    throw new DocumentRegistryError("Ngày văn bản không hợp lệ.");
  }
  if (!title || title.length > 500) throw new DocumentRegistryError("Trích yếu phải có từ 1 đến 500 ký tự.");
  const content = String(input.content || "");
  if (content.length > 20000) throw new DocumentRegistryError("Nội dung văn bản không được vượt quá 20.000 ký tự.");
  const fontSize = input.fontSize ?? 12;
  const pageSize = input.pageSize ?? "A4";
  const pageOrientation = input.pageOrientation ?? "portrait";
  const pageMarginMm = input.pageMarginMm ?? 25;
  if (!Number.isInteger(fontSize) || fontSize < 9 || fontSize > 24) {
    throw new DocumentRegistryError("Cỡ chữ phải từ 9 đến 24 pt.");
  }
  if (!["A4", "LETTER"].includes(pageSize)) throw new DocumentRegistryError("Khổ giấy không hợp lệ.");
  if (!["portrait", "landscape"].includes(pageOrientation)) throw new DocumentRegistryError("Hướng trang không hợp lệ.");
  if (!Number.isInteger(pageMarginMm) || ![10, 15, 20, 25, 30].includes(pageMarginMm)) {
    throw new DocumentRegistryError("Lề trang phải là 10, 15, 20, 25 hoặc 30 mm.");
  }
  const attachmentIds = Array.isArray(input.attachmentIds)
    ? Array.from(new Set(input.attachmentIds.map(value => String(value).trim()).filter(Boolean))).slice(0, 30)
    : [];
  return {
    typeId,
    documentDate,
    title,
    caseId: String(input.caseId || "").trim() || null,
    customerName: String(input.customerName || "").trim().slice(0, 200),
    branch: String(input.branch || "").trim().slice(0, 120),
    responsibleUserId: Number.isSafeInteger(input.responsibleUserId) ? input.responsibleUserId : null,
    signerName: String(input.signerName || "").trim().slice(0, 200),
    attachmentIds,
    notes: String(input.notes || "").trim().slice(0, 4000),
    content,
    fontSize,
    pageSize,
    pageOrientation,
    pageMarginMm,
  };
}

function readPolicy(database: Database.Database) {
  const row = database.prepare("SELECT value FROM settings WHERE key = ?").get("document_registry.numbering_policy") as
    | { value: string }
    | undefined;
  if (!row?.value) return { approved: false };
  try {
    const policy = JSON.parse(row.value);
    return {
      approved: policy?.approved === true,
      approvedBy: typeof policy?.approvedBy === "string" ? policy.approvedBy : null,
      approvedAt: typeof policy?.approvedAt === "string" ? policy.approvedAt : null,
      timezone: "Asia/Ho_Chi_Minh",
      sequenceScope: "company-year",
    };
  } catch (error) {
    console.error("[DocumentRegistry] Numbering policy is invalid:", error);
    return { approved: false };
  }
}

export function createDocumentRegistryService(database: Database.Database) {
  const getDocument = (id: string) => database.prepare(`${DOCUMENT_COLUMNS} WHERE d.id = ?`).get(id) as DocumentRegistryRecord | undefined;
  const getComparisonSource = (id: string) => {
    const source = database.prepare(`
      SELECT source_docx AS sourceDocx, title, content
      FROM document_registry
      WHERE id = ?
    `).get(id) as { sourceDocx: Buffer | null; title: string; content: string } | undefined;
    if (!source) return undefined;
    return {
      sourceDocx: source.sourceDocx ? Buffer.from(source.sourceDocx) : null,
      registeredText: [source.title, source.content].filter(Boolean).join("\n"),
    };
  };
  const getRequiredDocument = (id: string) => {
    const document = getDocument(id);
    if (!document) throw new DocumentRegistryError("Không tìm thấy bản ghi văn bản.");
    return document;
  };

  const audit = (actor: DocumentRegistryActor, action: string, entityId: string, details: unknown, reason = "") => {
    const now = new Date().toISOString();
    database.prepare(`
      INSERT INTO audit_logs
        (id, user, action, entityType, entityId, performedBy, performedAt, reason, result, time, details)
      VALUES (?, ?, ?, 'document_registry', ?, ?, ?, ?, 'SUCCESS', ?, ?)
    `).run(
      randomUUID(),
      actor.name || actor.username,
      action,
      entityId,
      actor.username || String(actor.id),
      now,
      reason,
      now,
      JSON.stringify(details ?? {}),
    );
  };

  const insertDraft = (actor: DocumentRegistryActor, input: DocumentRegistryInput, now: string) => {
    const values = normalizedInput(input);
    const type = database.prepare("SELECT id FROM document_registry_types WHERE id = ?").get(values.typeId);
    if (!type) throw new DocumentRegistryError("Loại văn bản không tồn tại.");
    if (input.sourceDocx && (
      input.sourceDocx.bytes.byteLength < 1
      || input.sourceDocx.bytes.byteLength > 15 * 1024 * 1024
      || !input.sourceDocx.filename.toLowerCase().endsWith(".docx")
      || !/^[a-f0-9]{64}$/.test(input.sourceDocx.sha256)
    )) {
      throw new DocumentRegistryError("Thông tin tệp Word không hợp lệ hoặc vượt quá 15 MB.");
    }
    const id = randomUUID();
    database.prepare(`
      INSERT INTO document_registry (
        id, type_id, document_date, title, case_id, customer_name, branch,
        drafter_id, responsible_user_id, signer_name, status, attachment_ids, notes, content,
        font_size, page_size, page_orientation, page_margin_mm,
        source_docx, source_docx_name, source_docx_sha256,
        created_by_id, created_at, updated_by_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, values.typeId, values.documentDate, values.title, values.caseId, values.customerName,
      values.branch || actor.branch || "", actor.id, values.responsibleUserId, values.signerName,
      JSON.stringify(values.attachmentIds), values.notes, values.content,
      values.fontSize, values.pageSize, values.pageOrientation, values.pageMarginMm,
      input.sourceDocx?.bytes ?? null, input.sourceDocx?.filename ?? null, input.sourceDocx?.sha256 ?? null,
      actor.id, now, actor.id, now,
    );
    audit(actor, "DOCUMENT_REGISTRY_DRAFT_CREATED", id, { typeId: values.typeId, caseId: values.caseId });
    return id;
  };

  const registerInsideTransaction = (id: string, actor: DocumentRegistryActor, registeredAt: Date) => {
    const document = database.prepare(`
      SELECT id, type_id AS typeId, status, created_by_id AS createdById,
             case_id AS caseId, title, content
      FROM document_registry WHERE id = ?
    `).get(id) as any;
    if (!document) throw new DocumentRegistryError("Không tìm thấy bản ghi văn bản.");
    if (document.status !== "DRAFT") throw new DocumentRegistryError("Chỉ bản nháp mới được cấp số.");
    if (Number(document.createdById) !== actor.id) throw new DocumentRegistryError("Chỉ người tạo bản nháp mới được đăng ký.");
    if (document.caseId && (!String(document.title || "").trim() || !String(document.content || "").trim())) {
      throw new DocumentRegistryError("Văn bản liên kết hồ sơ cần có trích yếu và nội dung trước khi cấp số.");
    }

    const type = database.prepare(`
      SELECT code, is_active AS isActive
      FROM document_registry_types WHERE id = ?
    `).get(document.typeId) as any;
    if (!type?.isActive) {
      throw new DocumentRegistryError("Loại văn bản đã ngừng sử dụng.");
    }

    const now = registeredAt.toISOString();
    const year = getNumberingYear(registeredAt);
    database.prepare(`
      INSERT INTO document_number_counters (numbering_year, last_number, updated_at)
      VALUES (?, 1, ?)
      ON CONFLICT(numbering_year) DO UPDATE
      SET last_number = document_number_counters.last_number + 1,
          updated_at = excluded.updated_at
    `).run(year, now);
    const counter = database.prepare("SELECT last_number FROM document_number_counters WHERE numbering_year = ?").get(year) as { last_number: number };
    const sequenceNumber = Number(counter.last_number);
    const registrationNumber = formatDocumentNumber(sequenceNumber, year, type.code);
    const content = String(document.content || "").replaceAll("{{registrationNumber}}", registrationNumber);
    const result = database.prepare(`
      UPDATE document_registry
      SET registration_number = ?, sequence_number = ?, numbering_year = ?,
          type_code_snapshot = ?, registered_at = ?, registered_by_id = ?,
          content = ?, status = 'REGISTERED', updated_by_id = ?, updated_at = ?
      WHERE id = ? AND status = 'DRAFT'
    `).run(registrationNumber, sequenceNumber, year, type.code, now, actor.id, content, actor.id, now, id);
    if (result.changes !== 1) throw new DocumentRegistryError("Bản nháp đã được thay đổi; vui lòng tải lại trước khi cấp số.");
    audit(actor, "DOCUMENT_REGISTRY_REGISTERED", id, { registrationNumber, numberingYear: year, sequenceNumber });
    return getRequiredDocument(id);
  };

  const createDraft = (actor: DocumentRegistryActor, input: DocumentRegistryInput): DocumentRegistryRecord => {
    const now = new Date().toISOString();
    const create = database.transaction(() => {
      const id = insertDraft(actor, input, now);
      return getRequiredDocument(id);
    });
    return create.immediate();
  };

  const createRegistered = (actor: DocumentRegistryActor, input: DocumentRegistryInput, registeredAt = new Date()): DocumentRegistryRecord => {
    const create = database.transaction(() => {
      const id = insertDraft(actor, input, registeredAt.toISOString());
      return registerInsideTransaction(id, actor, registeredAt);
    });
    return create.immediate();
  };

  const register = (id: string, actor: DocumentRegistryActor, registeredAt = new Date()): DocumentRegistryRecord => {
    const run = database.transaction(() => registerInsideTransaction(id, actor, registeredAt));
    return run.immediate();
  };

  const updateDraft = (id: string, actor: DocumentRegistryActor, input: DocumentRegistryInput): DocumentRegistryRecord => {
    const values = normalizedInput(input);
    const update = database.transaction(() => {
      const current = database.prepare("SELECT status, created_by_id AS createdById FROM document_registry WHERE id = ?").get(id) as any;
      if (!current) throw new DocumentRegistryError("Không tìm thấy bản ghi văn bản.");
      if (current.status !== "DRAFT" || Number(current.createdById) !== actor.id) {
        throw new DocumentRegistryError("Chỉ người tạo mới được cập nhật bản nháp chưa cấp số.");
      }
      const type = database.prepare("SELECT id FROM document_registry_types WHERE id = ?").get(values.typeId);
      if (!type) throw new DocumentRegistryError("Loại văn bản không tồn tại.");
      const now = new Date().toISOString();
      database.prepare(`
        UPDATE document_registry
        SET type_id = ?, document_date = ?, title = ?, case_id = ?, customer_name = ?,
            branch = ?, responsible_user_id = ?, signer_name = ?, attachment_ids = ?,
              notes = ?, content = ?, font_size = ?, page_size = ?, page_orientation = ?,
              page_margin_mm = ?, updated_by_id = ?, updated_at = ?
        WHERE id = ? AND status = 'DRAFT'
        `).run(
        values.typeId, values.documentDate, values.title, values.caseId, values.customerName,
        values.branch || actor.branch || "", values.responsibleUserId, values.signerName,
        JSON.stringify(values.attachmentIds), values.notes, values.content,
        values.fontSize, values.pageSize, values.pageOrientation, values.pageMarginMm, actor.id, now, id,
      );
      audit(actor, "DOCUMENT_REGISTRY_DRAFT_UPDATED", id, { typeId: values.typeId, caseId: values.caseId });
      return getRequiredDocument(id);
    });
    return update.immediate();
  };

  const getDocxVersions = (documentId: string): DocxVersionRecord[] => database.prepare(`
    SELECT version.id, version.document_id AS documentId, version.file_name AS fileName,
           version.file_sha256 AS fileSha256, version.comparison_coverage AS comparisonCoverage,
           version.compared_keywords AS comparedKeywords, version.missing_keywords AS missingKeywords,
           version.status, version.uploaded_by_id AS uploadedById, uploader.name AS uploadedByName,
           version.uploaded_at AS uploadedAt, version.reviewer_id AS reviewerId,
           reviewer.name AS reviewerName, version.reviewed_at AS reviewedAt,
           version.review_reason AS reviewReason
    FROM document_registry_docx_versions version
    JOIN users uploader ON uploader.id = version.uploaded_by_id
    LEFT JOIN users reviewer ON reviewer.id = version.reviewer_id
    WHERE version.document_id = ?
    ORDER BY version.uploaded_at DESC, version.id DESC
  `).all(documentId) as DocxVersionRecord[];

  const getPendingDocxVersions = () => database.prepare(`
    SELECT version.id, version.document_id AS documentId,
           document.registration_number AS registrationNumber, document.title,
           version.file_name AS fileName, version.comparison_coverage AS comparisonCoverage,
           version.missing_keywords AS missingKeywords, uploader.name AS uploadedByName,
           version.uploaded_at AS uploadedAt
    FROM document_registry_docx_versions version
    JOIN document_registry document ON document.id = version.document_id
    JOIN users uploader ON uploader.id = version.uploaded_by_id
    WHERE version.status = 'PENDING_QC'
    ORDER BY version.uploaded_at ASC, version.id ASC
  `).all() as Array<{
    id: string;
    documentId: string;
    registrationNumber: string;
    title: string;
    fileName: string;
    comparisonCoverage: number;
    missingKeywords: string;
    uploadedByName: string;
    uploadedAt: string;
  }>;

  const submitDocxVersion = (
    documentId: string,
    actor: DocumentRegistryActor,
    file: DocxVersionInput,
    comparison: DocxVersionComparison,
  ): DocxVersionRecord => {
    if (file.bytes.byteLength < 1 || file.bytes.byteLength > 15 * 1024 * 1024
      || !file.filename.toLowerCase().endsWith(".docx") || !/^[a-f0-9]{64}$/.test(file.sha256)) {
      throw new DocumentRegistryError("Thông tin tệp Word không hợp lệ hoặc vượt quá 15 MB.");
    }
    if (!Number.isFinite(comparison.coverage) || comparison.coverage < 0 || comparison.coverage > 1) {
      throw new DocumentRegistryError("Kết quả đối chiếu nội dung không hợp lệ.");
    }
    const id = randomUUID();
    const now = new Date().toISOString();
    const status = comparison.matches ? "MATCHED" : "PENDING_QC";
    const transaction = database.transaction(() => {
      const document = getDocument(documentId);
      if (!document || !["REGISTERED", "ISSUED"].includes(document.status)) {
        throw new DocumentRegistryError("Chỉ văn bản đã cấp số mới nhận được bản Word.");
      }
      database.prepare(`
        INSERT INTO document_registry_docx_versions (
          id, document_id, file_bytes, file_name, file_sha256, comparison_coverage,
          compared_keywords, missing_keywords, status, uploaded_by_id, uploaded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        documentId,
        file.bytes,
        file.filename,
        file.sha256,
        comparison.coverage,
        JSON.stringify(comparison.comparedKeywords),
        JSON.stringify(comparison.missingKeywords),
        status,
        actor.id,
        now,
      );
      audit(actor, comparison.matches ? "DOCUMENT_REGISTRY_WORD_MATCHED" : "DOCUMENT_REGISTRY_WORD_QC_REQUIRED",
        documentId, { versionId: id, registrationNumber: document.registrationNumber, coverage: comparison.coverage, missingKeywords: comparison.missingKeywords });
    });
    transaction.immediate();
    const result = getDocxVersions(documentId).find(version => version.id === id);
    if (!result) throw new DocumentRegistryError("Không thể tải lại phiên bản Word vừa lưu.");
    return result;
  };

  const reviewDocxVersion = (
    documentId: string,
    versionId: string,
    reviewer: DocumentRegistryActor,
    decision: "approve" | "reject",
    reasonInput = "",
  ): DocxVersionRecord => {
    const reason = String(reasonInput || "").trim();
    if (reason.length > 1000 || (decision === "reject" && !reason)) {
      throw new DocumentRegistryError("Khi từ chối cần nhập lý do (tối đa 1.000 ký tự).");
    }
    const now = new Date().toISOString();
    const transaction = database.transaction(() => {
      const version = database.prepare(`
        SELECT id, document_id AS documentId, file_bytes AS fileBytes, file_name AS fileName,
               file_sha256 AS fileSha256, uploaded_by_id AS uploadedById, status
        FROM document_registry_docx_versions
        WHERE id = ? AND document_id = ?
      `).get(versionId, documentId) as {
        id: string;
        documentId: string;
        fileBytes: Uint8Array;
        fileName: string;
        fileSha256: string;
        uploadedById: number;
        status: string;
      } | undefined;
      if (!version || version.status !== "PENDING_QC") {
        throw new DocumentRegistryError("Phiên bản Word không còn chờ kiểm soát chất lượng.");
      }
      if (version.uploadedById === reviewer.id) {
        throw new DocumentRegistryError("Người tải lên không thể tự duyệt phiên bản Word.");
      }
      const nextStatus = decision === "approve" ? "QC_APPROVED" : "QC_REJECTED";
      const result = database.prepare(`
        UPDATE document_registry_docx_versions
        SET status = ?, reviewer_id = ?, reviewed_at = ?, review_reason = ?
        WHERE id = ? AND status = 'PENDING_QC'
      `).run(nextStatus, reviewer.id, now, reason, versionId);
      if (result.changes !== 1) throw new DocumentRegistryError("Phiên bản Word đã được một người khác xử lý.");
      if (decision === "approve") {
        database.prepare(`
          UPDATE document_registry
          SET source_docx = ?, source_docx_name = ?, source_docx_sha256 = ?,
              updated_by_id = ?, updated_at = ?
          WHERE id = ?
        `).run(version.fileBytes, version.fileName, version.fileSha256, reviewer.id, now, documentId);
      }
      audit(reviewer, `DOCUMENT_REGISTRY_WORD_QC_${decision.toUpperCase()}`,
        documentId, { versionId, filename: version.fileName }, reason);
    });
    transaction.immediate();
    const result = getDocxVersions(documentId).find(version => version.id === versionId);
    if (!result) throw new DocumentRegistryError("Không thể tải lại phiên bản Word đã xử lý.");
    return result;
  };

  const getTypes = (includeInactive = true) => database.prepare(`
    SELECT id, name, code, type_group AS typeGroup, description, is_active AS isActive,
           code_approved_by AS codeApprovedBy, code_approved_at AS codeApprovedAt
    FROM document_registry_types
    ${includeInactive ? "" : "WHERE is_active = 1"}
    ORDER BY type_group, name
  `).all();

  const createType = (actor: DocumentRegistryActor, input: { id: string; name: string; code: string; group: string; description?: string }) => {
    const id = String(input.id || "").trim().toLowerCase();
    const name = String(input.name || "").trim();
    const group = String(input.group || "").trim();
    let code: string;
    try {
      code = normalizeDocumentTypeCode(input.code);
    } catch (error) {
      throw new DocumentRegistryError(error instanceof Error ? error.message : "Mã viết tắt không hợp lệ.");
    }
    if (!/^[a-z0-9-]{2,80}$/.test(id) || !name || name.length > 200 || !group || group.length > 100) {
      throw new DocumentRegistryError("Thông tin loại văn bản không hợp lệ.");
    }
    const now = new Date().toISOString();
    const create = database.transaction(() => {
      database.prepare(`
        INSERT INTO document_registry_types
          (id, name, code, type_group, description, is_active, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
      `).run(id, name, code, group, String(input.description || "").trim().slice(0, 1000), actor.username, now, now);
      audit(actor, "DOCUMENT_REGISTRY_TYPE_CREATED", id, { name, code, group });
      return database.prepare("SELECT id, name, code, type_group AS typeGroup, description, is_active AS isActive, code_approved_at AS codeApprovedAt FROM document_registry_types WHERE id = ?").get(id);
    });
    return create.immediate();
  };

  const updateType = (id: string, actor: DocumentRegistryActor, input: { name?: string; group?: string; description?: string; isActive?: boolean }) => {
    const current = database.prepare("SELECT * FROM document_registry_types WHERE id = ?").get(id) as any;
    if (!current) throw new DocumentRegistryError("Không tìm thấy loại văn bản.");
    const name = input.name === undefined ? current.name : String(input.name).trim();
    const group = input.group === undefined ? current.type_group : String(input.group).trim();
    const description = input.description === undefined ? current.description : String(input.description).trim();
    const isActive = input.isActive === undefined ? Boolean(current.is_active) : input.isActive === true;
    if (!name || name.length > 200 || !group || group.length > 100 || description.length > 1000) {
      throw new DocumentRegistryError("Thông tin loại văn bản không hợp lệ.");
    }
    const now = new Date().toISOString();
    const update = database.transaction(() => {
      database.prepare(`
        UPDATE document_registry_types SET name = ?, type_group = ?, description = ?, is_active = ?, updated_at = ?
        WHERE id = ?
      `).run(name, group, description, isActive ? 1 : 0, now, id);
      audit(actor, "DOCUMENT_REGISTRY_TYPE_UPDATED", id, { name, group, isActive });
      return database.prepare("SELECT id, name, code, type_group AS typeGroup, description, is_active AS isActive, code_approved_at AS codeApprovedAt FROM document_registry_types WHERE id = ?").get(id);
    });
    return update.immediate();
  };

  const approveTypeCode = (id: string, codeInput: string, actor: DocumentRegistryActor) => {
    let code: string;
    try {
      code = normalizeDocumentTypeCode(codeInput);
    } catch (error) {
      throw new DocumentRegistryError(error instanceof Error ? error.message : "Mã viết tắt không hợp lệ.");
    }
    const now = new Date().toISOString();
    const approve = database.transaction(() => {
      const result = database.prepare(`
        UPDATE document_registry_types
        SET code = ?, is_active = 1, code_approved_by = ?, code_approved_at = ?, updated_at = ?
        WHERE id = ?
      `).run(code, actor.username, now, now, id);
      if (result.changes !== 1) throw new DocumentRegistryError("Không tìm thấy loại văn bản.");
      audit(actor, "DOCUMENT_REGISTRY_TYPE_CODE_APPROVED", id, { code });
      return database.prepare("SELECT id, name, code, type_group AS typeGroup, description, is_active AS isActive, code_approved_by AS codeApprovedBy, code_approved_at AS codeApprovedAt FROM document_registry_types WHERE id = ?").get(id);
    });
    return approve.immediate();
  };

  const getNumberingPolicy = () => readPolicy(database);

  const approveNumberingPolicy = (actor: DocumentRegistryActor) => {
    const now = new Date().toISOString();
    const policy = {
      approved: true,
      approvedBy: actor.username,
      approvedAt: now,
      timezone: "Asia/Ho_Chi_Minh",
      sequenceScope: "company-year",
    };
    const update = database.transaction(() => {
      database.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run("document_registry.numbering_policy", JSON.stringify(policy));
      audit(actor, "DOCUMENT_REGISTRY_NUMBERING_POLICY_APPROVED", "company-year", policy);
    });
    update.immediate();
    return policy;
  };

  const issue = (id: string, actor: DocumentRegistryActor) => {
    const now = new Date().toISOString();
    const update = database.transaction(() => {
      const result = database.prepare(`
        UPDATE document_registry SET status = 'ISSUED', updated_by_id = ?, updated_at = ?
        WHERE id = ? AND status = 'REGISTERED'
      `).run(actor.id, now, id);
      if (result.changes !== 1) throw new DocumentRegistryError("Chỉ văn bản đã đăng ký mới được phát hành.");
      audit(actor, "DOCUMENT_REGISTRY_ISSUED", id, {});
      return getDocument(id);
    });
    return update.immediate();
  };

  const cancel = (id: string, actor: DocumentRegistryActor, reason: string) => {
    const cancellationReason = String(reason || "").trim();
    if (!cancellationReason || cancellationReason.length > 1000) throw new DocumentRegistryError("Lý do hủy là bắt buộc (tối đa 1.000 ký tự).");
    const now = new Date().toISOString();
    const update = database.transaction(() => {
      const result = database.prepare(`
        UPDATE document_registry
        SET status = 'CANCELLED', cancellation_reason = ?, cancelled_by_id = ?,
            cancelled_at = ?, updated_by_id = ?, updated_at = ?
        WHERE id = ? AND status IN ('REGISTERED', 'ISSUED')
      `).run(cancellationReason, actor.id, now, actor.id, now, id);
      if (result.changes !== 1) throw new DocumentRegistryError("Chỉ văn bản đã đăng ký hoặc đã phát hành mới được hủy.");
      audit(actor, "DOCUMENT_REGISTRY_CANCELLED", id, { status: "CANCELLED" }, cancellationReason);
      return getDocument(id);
    });
    return update.immediate();
  };

  const requestEdit = (documentId: string, actor: DocumentRegistryActor, reasonInput: string, fieldsInput: string[], proposedValues: Record<string, unknown> = {}): DocumentRegistryEditRequest => {
    const reason = String(reasonInput || "").trim();
    const fields = Array.from(new Set((Array.isArray(fieldsInput) ? fieldsInput : []).map(field => String(field))));
    if (!reason || reason.length > 1000) throw new DocumentRegistryError("Lý do yêu cầu chỉnh sửa là bắt buộc (tối đa 1.000 ký tự).");
    if (!fields.length || fields.some(field => !EDITABLE_FIELDS.has(field))) throw new DocumentRegistryError("Danh sách trường chỉnh sửa không hợp lệ.");
    for (const field of Object.keys(proposedValues)) {
      if (!fields.includes(field)) throw new DocumentRegistryError("Giá trị đề xuất vượt quá các trường đã yêu cầu.");
    }
    const current = database.prepare("SELECT status FROM document_registry WHERE id = ?").get(documentId) as { status?: string } | undefined;
    if (!current || !["REGISTERED", "ISSUED"].includes(String(current.status))) {
      throw new DocumentRegistryError("Chỉ văn bản đã đăng ký hoặc phát hành mới hỗ trợ yêu cầu chỉnh sửa.");
    }
    const id = randomUUID();
    const now = new Date().toISOString();
    const create = database.transaction(() => {
      database.prepare(`
        INSERT INTO document_registry_edit_requests
          (id, document_id, requester_id, reason, requested_fields, proposed_values, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
      `).run(id, documentId, actor.id, reason, JSON.stringify(fields), JSON.stringify(proposedValues), now);
      audit(actor, "DOCUMENT_REGISTRY_EDIT_REQUESTED", documentId, { requestId: id, fields }, reason);
      return database.prepare(`
        SELECT id, document_id AS documentId, requester_id AS requesterId, reason,
               requested_fields AS requestedFields, proposed_values AS proposedValues,
               status, created_at AS createdAt
        FROM document_registry_edit_requests WHERE id = ?
      `).get(id) as DocumentRegistryEditRequest;
    });
    return create.immediate();
  };

  const approveEdit = (requestId: string, reviewer: DocumentRegistryActor, fieldsInput: string[], reviewedAt = new Date()) => {
    const fields = Array.from(new Set((Array.isArray(fieldsInput) ? fieldsInput : []).map(field => String(field))));
    const now = reviewedAt.toISOString();
    const update = database.transaction(() => {
      const request = database.prepare(`
        SELECT id, document_id AS documentId, requester_id AS requesterId,
               requested_fields AS requestedFields, status
        FROM document_registry_edit_requests WHERE id = ?
      `).get(requestId) as any;
      if (!request || request.status !== "PENDING") throw new DocumentRegistryError("Yêu cầu không còn ở trạng thái chờ duyệt.");
      if (Number(request.requesterId) === reviewer.id) throw new DocumentRegistryError("Người yêu cầu không thể tự duyệt.");
      const requestedFields = JSON.parse(request.requestedFields) as string[];
      if (!fields.length || fields.some(field => !requestedFields.includes(field) || !EDITABLE_FIELDS.has(field))) {
        throw new DocumentRegistryError("Chỉ được duyệt các trường đã có trong yêu cầu.");
      }
      database.prepare(`
        UPDATE document_registry_edit_requests
        SET status = 'APPROVED', reviewer_id = ?, approved_fields = ?,
            reviewed_at = ?, expires_at = ?
        WHERE id = ? AND status = 'PENDING'
      `).run(reviewer.id, JSON.stringify(fields), now, new Date(reviewedAt.getTime() + 24 * 60 * 60 * 1000).toISOString(), requestId);
      audit(reviewer, "DOCUMENT_REGISTRY_EDIT_APPROVED", request.documentId, { requestId, fields });
      return database.prepare(`
        SELECT id, document_id AS documentId, requester_id AS requesterId,
               requested_fields AS requestedFields, approved_fields AS approvedFields,
               status, reviewer_id AS reviewerId, reviewed_at AS reviewedAt, expires_at AS expiresAt
        FROM document_registry_edit_requests WHERE id = ?
      `).get(requestId);
    });
    return update.immediate();
  };

  const rejectEdit = (requestId: string, reviewer: DocumentRegistryActor, reasonInput: string) => {
    const reason = String(reasonInput || "").trim();
    if (!reason || reason.length > 1000) throw new DocumentRegistryError("Lý do từ chối là bắt buộc (tối đa 1.000 ký tự).");
    const now = new Date().toISOString();
    const update = database.transaction(() => {
      const request = database.prepare("SELECT document_id AS documentId, status FROM document_registry_edit_requests WHERE id = ?").get(requestId) as any;
      if (!request || request.status !== "PENDING") throw new DocumentRegistryError("Yêu cầu không còn ở trạng thái chờ duyệt.");
      database.prepare(`
        UPDATE document_registry_edit_requests
        SET status = 'REJECTED', reviewer_id = ?, review_reason = ?, reviewed_at = ?
        WHERE id = ? AND status = 'PENDING'
      `).run(reviewer.id, reason, now, requestId);
      audit(reviewer, "DOCUMENT_REGISTRY_EDIT_REJECTED", request.documentId, { requestId }, reason);
    });
    update.immediate();
  };

  const applyAuthorizedEdit = (
    documentId: string,
    requestId: string,
    actor: DocumentRegistryActor,
    changes: Record<string, unknown>,
    now = new Date(),
  ) => {
    const update = database.transaction(() => {
      const request = database.prepare(`
        SELECT document_id AS documentId, requester_id AS requesterId,
               reviewer_id AS reviewerId, approved_fields AS approvedFields, status,
               expires_at AS expiresAt
        FROM document_registry_edit_requests WHERE id = ?
      `).get(requestId) as any;
      if (!request || request.documentId !== documentId || request.status !== "APPROVED") {
        throw new DocumentRegistryError("Không có quyền chỉnh sửa còn hiệu lực cho văn bản này.");
      }
      if (Number(request.requesterId) !== actor.id && Number(request.reviewerId) !== actor.id) {
        throw new DocumentRegistryError("Quyền chỉnh sửa chỉ dành cho người yêu cầu hoặc cấp đã phê duyệt.");
      }
      if (!request.expiresAt || Date.parse(request.expiresAt) <= now.getTime()) {
        throw new DocumentRegistryError("Quyền chỉnh sửa đã hết hạn.");
      }
      const approvedFields = JSON.parse(request.approvedFields) as string[];
      const fields = Object.keys(changes);
      if (!fields.length || fields.some(field => !approvedFields.includes(field) || !EDITABLE_FIELDS.has(field))) {
        throw new DocumentRegistryError("Có trường không nằm trong phạm vi được duyệt.");
      }
      const before = getDocument(documentId);
      if (!before || !["REGISTERED", "ISSUED"].includes(before.status as DocumentRegistryStatus)) {
        throw new DocumentRegistryError("Văn bản không còn ở trạng thái có thể chỉnh sửa.");
      }
      const assignments: string[] = [];
      const values: unknown[] = [];
      for (const field of fields) {
        const column = FIELD_COLUMNS[field];
        let value = changes[field];
        if (field === "documentDate") {
          value = String(value || "");
          const parsedDocumentDate = new Date(`${String(value)}T00:00:00.000Z`);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))
            || Number.isNaN(parsedDocumentDate.getTime())
            || parsedDocumentDate.toISOString().slice(0, 10) !== value) {
            throw new DocumentRegistryError("Ngày văn bản không hợp lệ.");
          }
        } else if (field === "title") {
          const title = String(value || "").trim();
          if (!title || title.length > 500) throw new DocumentRegistryError("Trích yếu phải có từ 1 đến 500 ký tự.");
          value = title;
        } else if (field === "responsibleUserId") {
          value = value === null || value === "" ? null : Number(value);
          if (value !== null && !Number.isSafeInteger(value)) throw new DocumentRegistryError("Người phụ trách không hợp lệ.");
        } else {
          const textValue = field === "content" ? String(value || "") : String(value || "").trim();
          const maximum = field === "content" ? 20000 : field === "notes" ? 4000 : 200;
          if (textValue.length > maximum) throw new DocumentRegistryError("Giá trị trường vượt quá độ dài cho phép.");
          value = textValue;
        }
        assignments.push(`${column} = ?`);
        values.push(value);
      }
      const updatedAt = now.toISOString();
      database.prepare(`
        UPDATE document_registry
        SET ${assignments.join(", ")}, updated_by_id = ?, updated_at = ?
        WHERE id = ?
      `).run(...values, actor.id, updatedAt, documentId);
      const consumed = database.prepare(`
        UPDATE document_registry_edit_requests SET status = 'CONSUMED', consumed_at = ?
        WHERE id = ? AND status = 'APPROVED' AND expires_at > ?
      `).run(updatedAt, requestId, updatedAt);
      if (consumed.changes !== 1) throw new DocumentRegistryError("Quyền chỉnh sửa đã được sử dụng hoặc hết hạn.");
      const after = getDocument(documentId);
      audit(actor, "DOCUMENT_REGISTRY_AUTHORIZED_EDIT_APPLIED", documentId, { requestId, before, after });
      return after;
    });
    return update.immediate();
  };

  const getHistory = (documentId: string) => database.prepare(`
    SELECT id, action, performedBy, performedAt, reason, result, details
    FROM audit_logs
    WHERE entityType = 'document_registry' AND entityId = ?
    ORDER BY performedAt ASC, id ASC
  `).all(documentId);

  const recordExport = (actor: DocumentRegistryActor, entityId: string, format: string, details: Record<string, unknown> = {}) => {
    const normalizedFormat = String(format).toLowerCase();
    if (!["docx", "pdf"].includes(normalizedFormat)) throw new DocumentRegistryError("Định dạng xuất không hợp lệ.");
    const transaction = database.transaction(() => {
      audit(actor, "DOCUMENT_REGISTRY_EXPORTED", entityId, { format: normalizedFormat, ...details });
    });
    transaction.immediate();
  };

  const getEditRequests = (status?: string) => database.prepare(`
    SELECT r.id, r.document_id AS documentId, d.registration_number AS registrationNumber,
           d.title, r.requester_id AS requesterId, requester.name AS requesterName,
           r.reason, r.requested_fields AS requestedFields, r.proposed_values AS proposedValues,
           r.status, r.reviewer_id AS reviewerId, reviewer.name AS reviewerName,
           r.review_reason AS reviewReason, r.approved_fields AS approvedFields,
           r.created_at AS createdAt, r.reviewed_at AS reviewedAt, r.expires_at AS expiresAt
    FROM document_registry_edit_requests r
    JOIN document_registry d ON d.id = r.document_id
    JOIN users requester ON requester.id = r.requester_id
    LEFT JOIN users reviewer ON reviewer.id = r.reviewer_id
    ${status ? "WHERE r.status = ?" : ""}
    ORDER BY r.created_at DESC
  `).all(...(status ? [status] : []));

  const getActiveEditGrant = (documentId: string, actorId: number, now = new Date()) => {
    database.prepare(`
      UPDATE document_registry_edit_requests SET status = 'EXPIRED'
      WHERE document_id = ? AND (requester_id = ? OR reviewer_id = ?)
        AND status = 'APPROVED' AND expires_at <= ?
    `).run(documentId, actorId, actorId, now.toISOString());
    return database.prepare(`
      SELECT id, document_id AS documentId, approved_fields AS approvedFields,
             proposed_values AS proposedValues, expires_at AS expiresAt
      FROM document_registry_edit_requests
      WHERE document_id = ? AND (requester_id = ? OR reviewer_id = ?)
        AND status = 'APPROVED' AND expires_at > ?
      ORDER BY reviewed_at DESC
      LIMIT 1
    `).get(documentId, actorId, actorId, now.toISOString());
  };

  const listDocuments = (filters: {
    query?: string;
    year?: number;
    typeId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    caseId?: string;
  } = {}) => {
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.year) { conditions.push("d.numbering_year = ?"); values.push(filters.year); }
    if (filters.typeId) { conditions.push("d.type_id = ?"); values.push(filters.typeId); }
    if (filters.status) { conditions.push("d.status = ?"); values.push(filters.status); }
    else { conditions.push("d.status <> 'CANCELLED'"); }
    if (filters.caseId) { conditions.push("d.case_id = ?"); values.push(filters.caseId); }
    if (filters.dateFrom) { conditions.push("d.document_date >= ?"); values.push(filters.dateFrom); }
    if (filters.dateTo) { conditions.push("d.document_date <= ?"); values.push(filters.dateTo); }
    if (filters.query) {
      const term = `%${filters.query.replace(/[\\%_]/g, "\\$&")}%`;
      conditions.push(`(d.registration_number LIKE ? ESCAPE '\\' OR d.title LIKE ? ESCAPE '\\'
        OR d.customer_name LIKE ? ESCAPE '\\' OR d.signer_name LIKE ? ESCAPE '\\'
        OR d.case_id LIKE ? ESCAPE '\\' OR t.name LIKE ? ESCAPE '\\'
        OR creator.name LIKE ? ESCAPE '\\' OR assignee.name LIKE ? ESCAPE '\\')`);
      values.push(term, term, term, term, term, term, term, term);
    }
    return database.prepare(`
      ${DOCUMENT_COLUMNS}
      LEFT JOIN users creator ON creator.id = d.created_by_id
      LEFT JOIN users assignee ON assignee.id = d.responsible_user_id
      ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
      ORDER BY COALESCE(d.registered_at, d.created_at) DESC, d.id DESC
    `).all(...values) as any[];
  };

  return {
    approveEdit,
    approveNumberingPolicy,
    approveTypeCode,
    applyAuthorizedEdit,
    cancel,
    createDraft,
    createRegistered,
    createType,
    getDocument,
    getComparisonSource,
    getDocxVersions,
    getPendingDocxVersions,
    getActiveEditGrant,
    getEditRequests,
    getHistory,
    getNumberingPolicy,
    getTypes,
    issue,
    listDocuments,
    register,
    rejectEdit,
    recordExport,
    requestEdit,
    reviewDocxVersion,
    submitDocxVersion,
    updateDraft,
    updateType,
  };
}
