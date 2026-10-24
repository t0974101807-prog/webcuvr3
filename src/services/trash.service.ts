import db from "../db/database";
import { syncRowToFirestore, deleteFromFirestore } from "../db/firestore-sync";
import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { SystemDataAccess, mapCategoryToDomain } from "../system/data-access/SystemDataAccess";
import { debugLog } from "../utils/logger";

export interface TrashItem {
  id: string;
  systemId?: string;
  originalTable: string;
  data: any;
  deletedAt: string;
  deletedBy?: string;
  reason?: string;
  previousStatus?: string;
}

export interface AuditLogEntry {
  id?: string;
  user?: string;
  action: string;
  entityType: string;
  entityId: string;
  performedBy: string;
  performedAt: string;
  reason?: string;
  result: "SUCCESS" | "FAILED" | "DENIED";
  details?: string | any;
}

export class TrashService {
  private static io: any = null;
  private static isPurging = false;

  private static removeUploadedFile(filePath?: string) {
    if (!filePath) return;
    try {
      const uploadRoot = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
      const absolutePath = path.resolve(uploadRoot, path.basename(filePath));
      if (absolutePath.startsWith(`${uploadRoot}${path.sep}`) && fs.existsSync(absolutePath)) {
        fs.unlinkSync(absolutePath);
      }
    } catch (err) {
      console.error("[TrashService] Error deleting uploaded file:", err);
    }
  }

  private static deleteCaseLinkedPaymentData(caseIds: string[], caseCodes: string[] = []) {
    const ids = Array.from(new Set(caseIds.map(value => String(value).trim()).filter(Boolean)));
    const codes = Array.from(new Set(caseCodes.map(value => String(value).trim()).filter(Boolean)));
    if (!ids.length && !codes.length) return;

    const inClause = (values: string[]) => values.map(() => "?").join(", ");
    const idCondition = ids.length ? `case_id IN (${inClause(ids)})` : "";
    const codeCondition = codes.length ? `case_code IN (${inClause(codes)})` : "";
    const directConditions = [idCondition, codeCondition].filter(Boolean).join(" OR ");
    const directParams = [...ids, ...codes];
    const paymentIds = (db.prepare(
      `SELECT id FROM payments WHERE ${directConditions}`
    ).all(...directParams) as Array<{ id: string }>).map(row => String(row.id));
    const paymentIdCondition = paymentIds.length ? `payment_id IN (${inClause(paymentIds)})` : "";
    const paymentRefCondition = paymentIds.length ? `payment_ref IN (${inClause(paymentIds)})` : "";
    const schedules = db.prepare(`
      SELECT id, payment_ref, qr_token
      FROM payment_schedules
      WHERE ${[directConditions, paymentIdCondition, paymentRefCondition].filter(Boolean).map(value => `(${value})`).join(" OR ")}
    `).all(...directParams, ...paymentIds, ...paymentIds) as Array<{
      id: string;
      payment_ref?: string;
      qr_token?: string;
    }>;
    const scheduleIds = schedules.map(row => String(row.id));
    const paymentRefs = Array.from(new Set([
      ...paymentIds,
      ...schedules.map(row => row.payment_ref || "")
    ].filter(Boolean)));
    const scheduleQrTokens = schedules.map(row => row.qr_token || "").filter(Boolean);
    const scheduleIdCondition = scheduleIds.length ? `schedule_id IN (${inClause(scheduleIds)})` : "";
    const paymentRefsCondition = paymentRefs.length ? `payment_ref IN (${inClause(paymentRefs)})` : "";
    const qrTokenCondition = scheduleQrTokens.length ? `token IN (${inClause(scheduleQrTokens)})` : "";

    db.transaction(() => {
      db.prepare(`
        DELETE FROM payment_transactions
        WHERE ${[idCondition, scheduleIdCondition, paymentRefsCondition].filter(Boolean).map(value => `(${value})`).join(" OR ")}
      `).run(...ids, ...scheduleIds, ...paymentRefs);
      db.prepare(`
        DELETE FROM payment_events
        WHERE ${[idCondition, paymentRefsCondition].filter(Boolean).map(value => `(${value})`).join(" OR ")}
      `).run(...ids, ...paymentRefs);
      db.prepare(`
        DELETE FROM payment_schedules
        WHERE ${[directConditions, paymentIdCondition, paymentRefsCondition].filter(Boolean).map(value => `(${value})`).join(" OR ")}
      `).run(...directParams, ...paymentIds, ...paymentRefs);
      db.prepare(`
        DELETE FROM case_qr_tokens
        WHERE ${[idCondition, qrTokenCondition].filter(Boolean).map(value => `(${value})`).join(" OR ")}
      `).run(...ids, ...scheduleQrTokens);
      db.prepare(`
        DELETE FROM payments
        WHERE ${directConditions}${paymentIds.length ? ` OR id IN (${inClause(paymentIds)})` : ""}
      `).run(...directParams, ...paymentIds);
    })();
  }

  private static redactCaseAuditEntries(caseIdentities: string[]) {
    const identities = Array.from(new Set(caseIdentities.map(value => String(value).trim()).filter(Boolean)));
    if (!identities.length) return;

    const placeholders = identities.map(() => "?").join(", ");
    db.prepare(`
      UPDATE audit_logs
      SET entityId = 'redacted',
          reason = 'Case data permanently erased',
          details = ?
      WHERE entityId IN (${placeholders})
        AND entityType IN (
          'cases', 'erp_records', 'litigation_cases', 'consultation_cases',
          'representation_cases', 'compliance_cases', 'arbitration_cases',
          'recycle_bin', 'payments', 'payment_schedules',
          'payment_transactions', 'payment_events', 'case_qr_tokens'
        )
    `).run(JSON.stringify({ caseDataErased: true }), ...identities);
  }

  static setSocketServer(io: any) {
    this.io = io;
  }

  /**
   * Log an action to the audit_logs table
   */
  static logAudit(entry: AuditLogEntry) {
    try {
      const id = entry.id || uuidv4();
      const user = entry.performedBy || "system";
      const time = entry.performedAt || new Date().toISOString();
      const detailsStr = typeof entry.details === "object" ? JSON.stringify(entry.details) : (entry.details || "");

      db.prepare(`
        INSERT INTO audit_logs (id, user, action, entityType, entityId, performedBy, performedAt, reason, result, time, details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        user,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.performedBy,
        entry.performedAt,
        entry.reason || "",
        entry.result,
        time,
        detailsStr
      );

      if (this.io) {
        try {
          this.io.to("audit_viewers").emit("activity_log_created", { id });
        } catch (ioErr) {
          console.error("[TrashService] Socket emit error:", ioErr);
        }
      }
    } catch (err) {
      console.error("[TrashService] Error logging audit:", err);
      // Fallback simple insert if legacy table
      try {
        db.prepare(`INSERT INTO audit_logs (id, user, action, time) VALUES (?, ?, ?, ?)`).run(
          entry.id || uuidv4(),
          entry.performedBy || "system",
          `${entry.action}:${entry.entityType}:${entry.entityId}`,
          entry.performedAt || new Date().toISOString()
        );
      } catch (fallbackErr) {
        console.error("[TrashService] Fallback audit log failed:", fallbackErr);
      }
    }
  }

  /**
   * Auto purge records in recycle_bin that have been deleted for more than 30 days
   */
  static async cleanupExpired(days: number = 30) {
    try {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      const expired = db.prepare("SELECT * FROM recycle_bin WHERE deleted_at < ?").all(cutoff) as any[];

      for (const item of expired) {
        const id = String(item.id);

        if (item.original_table === "files") {
          const file = db.prepare("SELECT path FROM files WHERE id = ?").get(id) as { path?: string } | undefined;
          this.removeUploadedFile(file?.path);
          db.prepare("DELETE FROM files WHERE id = ?").run(id);
          db.prepare("DELETE FROM case_text WHERE file_id = ?").run(id);
          db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ?").run(id, id);
          await deleteFromFirestore("recycle_bin", id);
          try { await deleteFromFirestore("files", id); } catch (e) {}
          this.logAudit({
            action: "PERMANENT_DELETE_FILE",
            entityType: "files",
            entityId: id,
            performedBy: "SYSTEM_AUTO_PURGE_30_DAYS",
            performedAt: new Date().toISOString(),
            reason: `Tự động dọn dẹp sau ${days} ngày trong thùng rác`,
            result: "SUCCESS",
            details: item.data
          });
          continue;
        }

        if (item.original_table === "chat_channels") {
          db.prepare("DELETE FROM chat_channels WHERE id = ?").run(id);
          db.prepare("DELETE FROM chat_channel_members WHERE channel_id = ?").run(id);
          db.prepare("DELETE FROM chat_messages WHERE channel_id = ?").run(id);
          db.prepare("DELETE FROM recycle_bin WHERE id = ?").run(id);
          await deleteFromFirestore("recycle_bin", id);
          try { await deleteFromFirestore("chat_channels", id); } catch (e) {}
          this.logAudit({
            action: "PERMANENT_DELETE_CHAT_CHANNEL",
            entityType: "chat_channels",
            entityId: id,
            performedBy: "SYSTEM_AUTO_PURGE_30_DAYS",
            performedAt: new Date().toISOString(),
            reason: `Tự động dọn dẹp sau ${days} ngày trong thùng rác`,
            result: "SUCCESS",
            details: item.data
          });
          continue;
        }

        // Remove from erp_records, cases, and recycle_bin
        const attachedFiles = db.prepare("SELECT id, path FROM files WHERE case_id = ? OR id = ?").all(id, id) as Array<{ id: string; path?: string }>;
        for (const file of attachedFiles) {
          this.removeUploadedFile(file.path);
          db.prepare("DELETE FROM case_text WHERE file_id = ?").run(file.id);
          try { await deleteFromFirestore("files", file.id); } catch (e) {}
        }
        SystemDataAccess.deleteRecord(id);
        db.prepare("DELETE FROM cases WHERE id = ?").run(id);
        db.prepare("DELETE FROM files WHERE case_id = ? OR id = ?").run(id, id);
        db.prepare("DELETE FROM court_schedule WHERE case_id = ?").run(id);
        try { db.prepare("DELETE FROM splits WHERE case_id = ?").run(id); } catch (e) {}
        try { db.prepare("DELETE FROM invoices WHERE case_id = ?").run(id); } catch (e) {}
        db.prepare("DELETE FROM finance_transactions WHERE description LIKE ? OR description LIKE ?").run(
          `Doanh thu từ hồ sơ ${id}:%`,
          `Ghi nhận doanh thu từ hồ sơ quét CCCD ${id}:%`
        );
        db.prepare("DELETE FROM recycle_bin WHERE id = ?").run(id);

        await deleteFromFirestore("recycle_bin", id);
        try {
          const domain = mapCategoryToDomain(item.data?.category || item.data?.practice_area);
          await deleteFromFirestore(`${domain}_cases`, id);
        } catch (err) {}
        await deleteFromFirestore("cases", id);

        this.logAudit({
          action: "PERMANENT_DELETE_CASE",
          entityType: item.original_table || "erp_records",
          entityId: "redacted",
          performedBy: "SYSTEM_AUTO_PURGE_30_DAYS",
          performedAt: new Date().toISOString(),
          reason: `Tự động dọn dẹp sau ${days} ngày trong thùng rác`,
          result: "SUCCESS",
          details: { caseDataErased: true }
        });
        this.redactCaseAuditEntries([id]);
      }

      return expired.length;
    } catch (err) {
      console.error("[TrashService] cleanupExpired error:", err);
      return 0;
    }
  }

  /**
   * Helper to ensure an ID strictly uses the 'HS-' prefix for case records
   * Replaces contract-specific prefixes (such as HD-, HD, UQ-, UQ, DN-, DN) with HS-
   */
  static ensureHsPrefix(id: string, data?: any): string {
    if (!id) return "HS-UNKNOWN";
    const sId = String(id).trim();

    // 1. Check if data contains an explicit HS- candidate first
    if (data) {
      const candidates = [
        data.masterId,
        data.systemId,
        data.caseId,
        data.case_id,
        data.caseCode,
        data.case_code,
        data.recordId,
        data.id
      ].filter(Boolean).map(x => String(x).trim());

      const hsDashMatch = candidates.find(c => /^HS-/i.test(c));
      if (hsDashMatch) return hsDashMatch;

      const hsMatch = candidates.find(c => /^HS/i.test(c));
      if (hsMatch) return hsMatch.replace(/^HS-?/i, "HS-");
    }

    if (/^HS-/i.test(sId)) {
      return sId;
    }
    if (/^HS/i.test(sId)) {
      return sId.replace(/^HS-?/i, "HS-");
    }
    if (/^HD-HS-/i.test(sId)) {
      return sId.replace(/^HD-HS-/i, "HS-");
    }
    if (/^HD-/i.test(sId)) {
      return sId.replace(/^HD-/i, "HS-");
    }
    if (/^HD/i.test(sId)) {
      return sId.replace(/^HD/i, "HS-");
    }
    if (/^UQ-?/i.test(sId)) {
      return sId.replace(/^UQ-?/i, "HS-");
    }
    if (/^DN-?/i.test(sId)) {
      return sId.replace(/^DN-?/i, "HS-");
    }

    return `HS-${sId}`;
  }

  /**
   * Helper to resolve canonical Case Master ID
   * Prioritizes Dossier code starting with HS (e.g. HS-E2E-001, HS001)
   * Strictly avoids contract ID (HD001) or authorization ID (UQ001) replacing master ID
   */
  static resolveMasterId(data: any, fallbackId: string): string {
    const candidates = [
      fallbackId,
      data?.systemId,
      data?.masterId,
      data?.caseId,
      data?.case_id,
      data?.caseCode,
      data?.case_code,
      data?.id,
      data?.recordId
    ].filter(Boolean).map(x => String(x).trim());

    // 1. Highest priority: ID starting with HS- or HS
    const hsDashMatch = candidates.find(c => /^HS-/i.test(c));
    if (hsDashMatch) return hsDashMatch;

    const hsMatch = candidates.find(c => /^HS/i.test(c));
    if (hsMatch) return hsMatch;

    // 2. Do not let HD (contract) or UQ (authorization) take over
    const nonContract = candidates.find(c => !/^HD/i.test(c) && !/^UQ/i.test(c));
    if (nonContract) return nonContract;

    return candidates[0] || fallbackId;
  }

  static resolveSystemId(data: any, fallbackId: string): string {
    const value = data?.systemId ?? data?.system_id ?? fallbackId ?? data?.masterId ?? data?.id;
    return String(value || "").trim();
  }
  private static getIdentityValues(...records: any[]): string[] {
    const values = records.flatMap(record => record && typeof record === "object" ? [
      record.id,
      record.master_id,
      record.masterId,
      record.systemId,
      record.system_id,
      record.originalId,
      record.original_id,
      record.contractId,
      record.authContractId,
      record.caseId,
      record.case_id,
      record.recordId,
      record.code
    ] : []);
    return Array.from(new Set(values
      .filter((value: any) => value !== undefined && value !== null)
      .map((value: any) => String(value).trim())
      .filter(Boolean)));
  }

  static findRecycleBinRowsByAnyIdentity(targetId: string): any[] {
    const normalizedTarget = String(targetId || "").trim();
    if (!normalizedTarget) return [];

    const aliasSet = new Set<string>([normalizedTarget]);
    const matchedRecord = SystemDataAccess.getAllRecords().find((record: any) => {
      const identities = this.getIdentityValues(record);
      return identities.includes(normalizedTarget);
    });

    if (matchedRecord) {
      for (const value of this.getIdentityValues(matchedRecord)) aliasSet.add(value);
    }

    const allBinRows = db.prepare("SELECT * FROM recycle_bin").all() as any[];
    const matchingRows: any[] = [];
    for (const row of allBinRows) {
      let data: any = {};
      try {
        data = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
      } catch (e) {}

      const rowIdentities = this.getIdentityValues(row, data);

      if (rowIdentities.some(identity => aliasSet.has(identity))) {
        matchingRows.push(row);
      }
    }

    return matchingRows;
  }

  static findRecycleBinRowByAnyIdentity(targetId: string): any {
    return this.findRecycleBinRowsByAnyIdentity(targetId)[0] || null;
  }

  /**
   * Perform Soft Delete on a record (ACTIVE -> TRASHED)
   */
  static async softDelete(
    id: string,
    performedBy: string,
    reason: string = "Người dùng xóa hồ sơ",
    fallbackData?: any
  ): Promise<any> {
    const stringId = String(id).trim();
    debugLog(`[TRASH DEBUG] softDelete called for ID: ${stringId}, performedBy: ${performedBy}, reason: ${reason}`);
    let originalData: any = null;

    // 1. Check existing record in erp_records by exact ID
    const existingRecord = SystemDataAccess.getRecordById(stringId);
    if (existingRecord) {
      originalData = existingRecord;
      debugLog("[TRASH DEBUG] Found record in specialized/domain repositories:", existingRecord.id);
    }

    // 1b. If not found by exact ID, search erp_records by parsing JSON
    if (!originalData) {
      try {
        const allErp = SystemDataAccess.getAllRecords();
        for (const parsed of allErp) {
          try {
            if (
              String(parsed.id) === stringId ||
              String(parsed.contractId) === stringId ||
              String((parsed as any).systemId) === stringId ||
              String((parsed as any).authContractId) === stringId
            ) {
              originalData = parsed;
              debugLog("[TRASH DEBUG] Found matching record by alias scan:", parsed.id);
              break;
            }
          } catch (e) {}
        }
      } catch (scanErr) {}
    }

    // 2. Check fallbackData if provided
    if (!originalData && fallbackData) {
      originalData = { ...fallbackData };
      debugLog("[TRASH DEBUG] Using fallbackData as originalData source");
    }

    // 3b. Check cases table if exists
    if (!originalData) {
      try {
        const caseRow = db.prepare("SELECT * FROM cases WHERE id = ?").get(stringId) as any;
        if (caseRow) {
          const fallbackStatus = caseRow.status && caseRow.status !== "TRASHED"
            ? caseRow.status
            : (caseRow.previous_status || caseRow.previousStatus || "Đang xử lý");

          originalData = {
            id: stringId,
            systemId: stringId,
            title: caseRow.name || `Hồ sơ ${stringId}`,
            client: caseRow.client || "Khách hàng",
            feeAmount: caseRow.fee || 0,
            status: fallbackStatus,
            date: new Date().toLocaleDateString("vi-VN")
          };
          debugLog("[TRASH DEBUG] Synthesized originalData from cases table:", stringId);
        }
      } catch (caseQueryErr) {}
    }

    // 4. Fallback default structure if totally missing
    if (!originalData) {
      originalData = {
        id: stringId,
        systemId: stringId,
        title: `Hồ sơ ${stringId}`,
        client: "Khách hàng",
        status: "Đang xử lý",
        date: new Date().toLocaleDateString("vi-VN")
      };
      debugLog("[TRASH DEBUG] Created default fallback originalData structure");
    }

    // Determine resolved masterId with strict priority (HS-E2E-001 over HD001/UQ001)
    const resolvedMasterId = this.resolveMasterId(originalData, stringId);
    const systemId = this.resolveSystemId(originalData, resolvedMasterId);
    debugLog(`[TRASH DEBUG] Resolved masterId: ${resolvedMasterId}`);

    const sameSystemRecords = SystemDataAccess.getAllRecords().filter((record: any) =>
      String(record.systemId ?? record.system_id ?? "").trim() === systemId
    );
    const recordById = new Map<string, any>();
    for (const record of sameSystemRecords) {
      if (record.id) recordById.set(String(record.id), record);
    }
    if (originalData.id) recordById.set(String(originalData.id), originalData);

    // Include every stored copy of the same logical record, not only the selected row's aliases.
    const aliasIds = Array.from(
      new Set(
        [
          resolvedMasterId,
          stringId,
          originalData.id ? String(originalData.id) : null,
          originalData.systemId ? String(originalData.systemId) : null,
          originalData.contractId ? String(originalData.contractId) : null,
          originalData.authContractId ? String(originalData.authContractId) : null,
          ...sameSystemRecords.flatMap((record: any) => [
            record.id,
            record.masterId,
            record.master_id,
            record.contractId,
            record.authContractId
          ])
        ].filter(Boolean) as string[]
      )
    );

    // --- ENFORCE THREE-LEVEL VALIDATION GUARDS (PART 1 & 2) ---
    // 1. Kiểm tra trạng thái đóng hoặc lưu trữ của hồ sơ
    const recordStatus = originalData.status || originalData.currentStatus;
    if (recordStatus === "Closed" || recordStatus === "Archived" || recordStatus === "Đã đóng" || recordStatus === "Lưu trữ") {
      throw new Error("CHẶN THAO TÁC: Hồ sơ vụ việc đã chuyển sang trạng thái Đóng (Closed) hoặc Lưu trữ (Archived). Hệ thống tự động khóa dữ liệu lịch sử doanh nghiệp, không được phép xóa cứng.");
    }

    // 2. Kiểm tra ràng buộc tài chính (Module Finance)
    for (const aId of aliasIds) {
      try {
        const finCheck = db.prepare("SELECT COUNT(*) as count FROM finance_transactions WHERE case_id = ?").get(aId) as { count: number };
        if (finCheck && finCheck.count > 0) {
          throw new Error(`KHÔNG THỂ XÓA: Hồ sơ này đã phát sinh các chứng từ thù lao, chi phí hoặc hóa đơn dịch vụ pháp lý tại Module Finance. Bạn phải truy cập Module Finance để hủy gỡ các liên kết tài chính trước.`);
        }
      } catch (err: any) {
        if (err.message && err.message.includes("KHÔNG THỂ XÓA")) throw err;
      }
    }

    // Map Domain Type and Domain Name for hidden database classification
    const rawCategory = originalData.category || originalData.practice_area || "tranh_tung";
    let domainType = "LITIGATION";
    let domainName = "Tranh tụng";
    const catStr = String(rawCategory).toLowerCase();

    if (catStr.includes("tranh_tung") || catStr.includes("tranh tụng") || catStr.includes("litigation")) {
      domainType = "LITIGATION";
      domainName = "Tranh tụng";
    } else if (catStr.includes("tu_van") || catStr.includes("tư vấn") || catStr.includes("advisory") || catStr.includes("consultation") || catStr.includes("co_van")) {
      domainType = "ADVISORY";
      domainName = "Tư vấn Pháp luật";
    } else if (catStr.includes("dai_dien") || catStr.includes("đại diện") || catStr.includes("representation")) {
      domainType = "REPRESENTATION";
      domainName = "Đại diện Ngoài tố tụng";
    } else if (catStr.includes("phap_che") || catStr.includes("pháp chế") || catStr.includes("corporate_internal") || catStr.includes("compliance") || catStr.includes("nội bộ")) {
      domainType = "CORPORATE_INTERNAL";
      domainName = "Pháp chế & Nội bộ";
    } else if (catStr.includes("trong_tai") || catStr.includes("trọng tài") || catStr.includes("arbitration_mediation") || catStr.includes("arbitration") || catStr.includes("hòa giải")) {
      domainType = "ARBITRATION_MEDIATION";
      domainName = "Trọng tài & Hòa giải";
    }

    const previousStatus =
      originalData.status && originalData.status !== "TRASHED"
        ? originalData.status
        : originalData.previousStatus || "Đang xử lý";

    const now = new Date().toISOString();

    // Prepare complete soft-deleted payload preserving ALL existing attributes
    const trashedData = {
      ...originalData,
      id: resolvedMasterId,
      masterId: resolvedMasterId,
      systemId,
      deleted: true,
      is_deleted: true,
      deletedAt: now,
      deleted_at: now,
      deletedBy: performedBy,
      deleted_by: performedBy,
      status: "TRASHED",
      previousStatus: previousStatus,
      deleteReason: reason,
      domain_type: domainType,
      domain_name: domainName,
      title: originalData.title || originalData.name || `Hồ sơ ${resolvedMasterId}`,
      client: originalData.client || originalData.customer || "Khách hàng",
      practice_area: rawCategory
    };

    const dataJson = JSON.stringify(trashedData);
    debugLog("[TRASH DEBUG] List of associated alias IDs to mark as soft-deleted:", aliasIds);

    // ATOMIC TRANSACTION: (1) read record (done), (2) identify masterId (done), (3) insert recycle_bin, (4) update cases, (5) update related data
    const softDeleteTx = db.transaction(() => {
      // Primary row in recycle_bin with masterId = resolvedMasterId
      db.prepare(`
        INSERT OR REPLACE INTO recycle_bin (id, master_id, masterId, systemId, originalId, original_table, data, deleted_at, deleted_by, reason, previous_status)
        VALUES (?, ?, ?, ?, ?, 'cases', ?, ?, ?, ?, ?)
      `).run(
        resolvedMasterId,
        resolvedMasterId,
        resolvedMasterId,
        systemId,
        resolvedMasterId,
        dataJson,
        now,
        performedBy,
        reason,
        previousStatus
      );

      // Save soft-deleted state to erp_records and recycle_bin for all associated IDs
      for (const aId of aliasIds) {
        const sourceRecord = recordById.get(aId) || originalData;
        const sourceStatus = sourceRecord.status || sourceRecord.currentStatus;
        const aliasPreviousStatus =
          sourceStatus && sourceStatus !== "TRASHED"
            ? sourceStatus
            : sourceRecord.previousStatus || previousStatus;
        const aliasTrashedData = {
          ...sourceRecord,
          id: sourceRecord.id || resolvedMasterId,
          masterId: resolvedMasterId,
          systemId,
          deleted: true,
          is_deleted: true,
          deletedAt: now,
          deleted_at: now,
          deletedBy: performedBy,
          deleted_by: performedBy,
          status: "TRASHED",
          previousStatus: aliasPreviousStatus,
          deleteReason: reason,
          domain_type: domainType,
          domain_name: domainName,
          title: sourceRecord.title || sourceRecord.name || `Hồ sơ ${resolvedMasterId}`,
          client: sourceRecord.client || sourceRecord.customer || "Khách hàng",
          practice_area: sourceRecord.category || sourceRecord.practice_area || rawCategory
        };
        const aliasDataJson = JSON.stringify(aliasTrashedData);

        if (aId !== resolvedMasterId) {
          db.prepare(`
            INSERT OR REPLACE INTO recycle_bin (id, master_id, masterId, systemId, originalId, original_table, data, deleted_at, deleted_by, reason, previous_status)
            VALUES (?, ?, ?, ?, ?, 'cases', ?, ?, ?, ?, ?)
          `).run(
            aId,
            resolvedMasterId,
            resolvedMasterId,
            systemId,
            aId,
            aliasDataJson,
            now,
            performedBy,
            reason,
            aliasPreviousStatus
          );
        }

        if (recordById.has(aId)) {
          SystemDataAccess.saveRecord({ ...aliasTrashedData, id: aId });
        }

        // Update cases table with hidden fields is_deleted, deleted_at, domain_type, domain_name
        const caseExists = db.prepare("SELECT id FROM cases WHERE id = ?").get(aId);
        if (caseExists) {
          db.prepare(`
            UPDATE cases 
            SET is_deleted = 1, deleted_at = ?, deleted_by = ?, delete_reason = ?, domain_type = ?, domain_name = ?
            WHERE id = ?
          `).run(now, performedBy, reason, domainType, domainName, aId);
          debugLog(`[TRASH DEBUG] Updated is_deleted=1 in cases table for ID: ${aId}`);
        } else if (aId === resolvedMasterId) {
          db.prepare(`
            INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at, deleted_by, delete_reason, domain_type, domain_name)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
          `).run(
            resolvedMasterId,
            trashedData.title || trashedData.name || `Hồ sơ ${resolvedMasterId}`,
            trashedData.client || "",
            Number(trashedData.revenue || trashedData.feeAmount || 0),
            now,
            performedBy,
            reason,
            domainType,
            domainName
          );
          debugLog(`[TRASH DEBUG] Inserted soft-deleted record in cases table for ID: ${resolvedMasterId}`);
        }

        // Keep attachment bytes intact while the parent record is in the recycle bin.
        try {
          db.prepare("UPDATE files SET is_deleted = 1, deleted_at = ?, deleted_by = ?, delete_reason = ? WHERE case_id = ?").run(now, performedBy, reason, aId);
        } catch (cleanupErr) {
          console.error("[TrashService] Failed to mark attached files as deleted:", cleanupErr);
        }
      }
    });

    try {
      softDeleteTx();
      debugLog(`[TRASH DEBUG] Soft delete transaction committed successfully for ${resolvedMasterId}`);
    } catch (txErr) {
      console.error("[TRASH DEBUG] Soft delete transaction failed, rolled back:", txErr);
      throw txErr;
    }

    // Sync to Firestore & write audit log (post-commit)
    for (const aId of aliasIds) {
      try {
        const domain = mapCategoryToDomain(trashedData.practice_area || trashedData.category);
        await syncRowToFirestore("erp_records", aId);
        await syncRowToFirestore(`${domain}_cases`, aId);
        await syncRowToFirestore("cases", aId);
        await deleteFromFirestore("recycle_bin", aId);
        debugLog(`[TRASH DEBUG] Synced restored ID ${aId} to Firestore.`);
      } catch (fsErr) {
        console.error("[TrashService] Firestore sync error for id:", aId, fsErr);
      }
    }

    // Write audit log
    this.logAudit({
      action: "DELETE_CASE",
      entityType: "erp_records",
      entityId: resolvedMasterId,
      performedBy: performedBy,
      performedAt: now,
      reason: reason,
      result: "SUCCESS",
      details: { title: trashedData.title, client: trashedData.client, previousStatus, aliasIds }
    });

    debugLog(`[TRASH DEBUG] softDelete process completed successfully for ID: ${stringId}`);
    return trashedData;
  }

  /**
   * Soft Delete a Chat Channel (Hoạt động -> TRASHED in Recycle Bin)
   */
  static async softDeleteChannel(
    channelId: string | number,
    performedBy: string,
    reason: string = "Người dùng thực hiện xóa kênh trò chuyện"
  ): Promise<any> {
    const sId = String(channelId);
    const now = new Date().toISOString();

    const chanRow = db.prepare("SELECT * FROM chat_channels WHERE id = ?").get(channelId) as any;
    if (!chanRow) {
      throw new Error("Không tìm thấy kênh trò chuyện để xóa");
    }
    const channelMemberIds = (db.prepare("SELECT user_id FROM chat_channel_members WHERE channel_id = ?").all(channelId) as Array<{ user_id: number }>)
      .map((member) => Number(member.user_id));

    const chanData = {
      ...chanRow,
      id: sId,
      title: chanRow.name,
      name: chanRow.name,
      description: chanRow.description,
      is_private: chanRow.is_private,
      category: chanRow.category || "general",
      department: chanRow.department,
      branch: chanRow.branch,
      case_id: chanRow.case_id,
      case_code: chanRow.case_code,
      case_title: chanRow.case_title,
      deleted: true,
      is_deleted: true,
      deletedAt: now,
      deletedBy: performedBy,
      deleteReason: reason,
      status: "TRASHED",
      previousStatus: "Hoạt động"
    };

    db.prepare(`
      UPDATE chat_channels
      SET is_deleted = 1, deleted_at = ?, deleted_by = ?, delete_reason = ?
      WHERE id = ?
    `).run(now, performedBy, reason, channelId);

    db.prepare(`
      INSERT OR REPLACE INTO recycle_bin (id, original_table, data, deleted_at, deleted_by, reason, previous_status)
      VALUES (?, 'chat_channels', ?, ?, ?, ?, 'Hoạt động')
    `).run(sId, JSON.stringify(chanData), now, performedBy, reason);

    // Write audit log
    this.logAudit({
      action: "DELETE_CHAT_CHANNEL",
      entityType: "chat_channels",
      entityId: sId,
      performedBy: performedBy,
      performedAt: now,
      reason: reason,
      result: "SUCCESS",
      details: { name: chanRow.name, category: chanRow.category, case_id: chanRow.case_id }
    });

    // Sync to Firestore
    try {
      await syncRowToFirestore("chat_channels", sId);
      await syncRowToFirestore("recycle_bin", sId);
    } catch (e) {}

    // Emit socket
    if (this.io) {
      try {
        if (Number(chanData.is_private) === 1) {
          for (const userId of channelMemberIds) this.io.to(`chat_user_${userId}`).emit("chat_channel_deleted", { id: sId });
          const roomName = `chat_channel_${sId}`;
          this.io.to(roomName).emit("chat_channel_deleted", { id: sId });
          this.io.in(roomName).socketsLeave(roomName);
        } else {
          this.io.emit("chat_channel_deleted", { id: sId, channel: chanData });
        }
        this.io.emit("recycle_bin_updated", { action: "add", id: sId });
      } catch (e) {}
    }

    return chanData;
  }

  /**
   * Restore a trashed record (TRASHED -> ACTIVE)
   */
  static async restore(id: string, performedBy: string): Promise<any> {
    const stringId = String(id).trim();
    debugLog(`[TRASH DEBUG] restore called for ID: ${stringId}, performedBy: ${performedBy}`);
    let recordData: any = null;

    // 1. Check in recycle_bin by any stable identity, including legacy row IDs and systemId values.
    const matchingBinRows = this.findRecycleBinRowsByAnyIdentity(stringId);
    let binRow = matchingBinRows[0] || null;
    if (!binRow) {
      const legacyExact = db.prepare("SELECT * FROM recycle_bin WHERE id = ?").get(stringId) as any;
      if (legacyExact) binRow = legacyExact;
    }
    if (!binRow) {
      const legacyMaster = db.prepare("SELECT * FROM recycle_bin WHERE master_id = ?").get(stringId) as any;
      if (legacyMaster) binRow = legacyMaster;
    }
    if (binRow && !matchingBinRows.some(row => String(row.id) === String(binRow.id))) {
      matchingBinRows.push(binRow);
    }

    if (binRow && binRow.original_table === "chat_channels") {
      let chanData: any = {};
      try {
        chanData = typeof binRow.data === "string" ? JSON.parse(binRow.data) : binRow.data;
      } catch (e) {}

      db.prepare(`
        UPDATE chat_channels 
        SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL 
        WHERE id = ?
      `).run(stringId);

      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ?").run(stringId, stringId);

      this.logAudit({
        action: "RESTORE_CHAT_CHANNEL",
        entityType: "chat_channels",
        entityId: stringId,
        performedBy: performedBy,
        performedAt: new Date().toISOString(),
        reason: "Khôi phục kênh trò chuyện từ thùng rác",
        result: "SUCCESS",
        details: chanData
      });

      try {
        await deleteFromFirestore("recycle_bin", stringId);
        await syncRowToFirestore("chat_channels", stringId);
      } catch (e) {}

      if (this.io) {
        try {
          const restoredChannel = { ...chanData, is_deleted: 0 };
          if (Number(restoredChannel.is_private) === 1) {
            const memberIds = db.prepare("SELECT user_id FROM chat_channel_members WHERE channel_id = ?").all(stringId) as Array<{ user_id: number }>;
            const recipientIds = new Set([Number(restoredChannel.created_by), ...memberIds.map((member) => Number(member.user_id))]);
            for (const userId of recipientIds) {
              const userRoom = `chat_user_${userId}`;
              this.io.to(userRoom).emit("chat_channel_created", restoredChannel);
              this.io.to(userRoom).emit("chat_channel_restored", { id: stringId });
              this.io.in(userRoom).socketsJoin(`chat_channel_${stringId}`);
            }
          } else {
            this.io.emit("chat_channel_created", restoredChannel);
            this.io.emit("chat_channel_restored", { id: stringId, channel: chanData });
          }
          this.io.emit("recycle_bin_updated", { action: "restore", id: stringId });
        } catch (e) {}
      }

      return chanData;
    }

    if (binRow && binRow.original_table === "files") {
      db.prepare(`
        UPDATE files 
        SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL 
        WHERE id = ?
      `).run(stringId);

      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ?").run(stringId, stringId);

      this.logAudit({
        action: "RESTORE_FILE",
        entityType: "files",
        entityId: stringId,
        performedBy: performedBy,
        performedAt: new Date().toISOString(),
        reason: "Khôi phục tệp tin từ thùng rác",
        result: "SUCCESS",
        details: binRow.data
      });

      try {
        return typeof binRow.data === "string" ? JSON.parse(binRow.data) : binRow.data;
      } catch (e) {
        return binRow.data;
      }
    }

    if (binRow && binRow.data) {
      try {
        recordData = JSON.parse(binRow.data);
      } catch (e) {}
    }

    // 1b. Search recycle_bin by scanning JSON if not matched
    if (!recordData) {
      const allBins = db.prepare("SELECT * FROM recycle_bin").all() as any[];
      for (const row of allBins) {
        try {
          const parsed = JSON.parse(row.data);
          if (
            String(parsed.id) === stringId ||
            String(parsed.contractId) === stringId ||
            String(parsed.systemId) === stringId ||
            String(parsed.masterId) === stringId
          ) {
            recordData = parsed;
            break;
          }
        } catch (e) {}
      }
    }

    // 2. Check in erp_records table
    if (!recordData) {
      const existingErp = SystemDataAccess.getRecordById(stringId);
      if (existingErp) {
        recordData = existingErp;
      }
    }

    if (!recordData) {
      throw new Error("Không tìm thấy hồ sơ trong thùng rác hoặc hồ sơ đã hết hạn tự xóa.");
    }

    const recordIdentityValues = [recordData.id, recordData.masterId, recordData.systemId, recordData.contractId]
      .filter(Boolean)
      .map((value: any) => String(value).trim());
    const authoritativeRecord = SystemDataAccess.getAllRecords().find((record: any) => {
      const identities = [record.id, record.masterId, record.systemId, record.contractId, record.authContractId]
        .filter(Boolean)
        .map((value: any) => String(value).trim());
      return identities.some((identity: string) => identity === stringId || recordIdentityValues.includes(identity));
    });
    if (authoritativeRecord) {
      recordData = {
        ...recordData,
        ...authoritativeRecord,
        previousStatus: recordData.previousStatus || authoritativeRecord.previousStatus
      };
    }

    const previousStatus = recordData.previousStatus || "Đang xử lý";
    const now = new Date().toISOString();

    // Determine resolved masterId with requested high priority
    const resolvedMasterId = String(
      recordData.masterId ||
      recordData.systemId ||
      recordData.id ||
      stringId
    ).trim();
    const resolvedSystemId = this.resolveSystemId(authoritativeRecord || recordData, stringId);
    debugLog(`[TRASH DEBUG] restore resolving masterId: ${resolvedMasterId}`);

    // Clean soft delete flags
    const restoredData = {
      ...recordData,
      id: stringId,
      masterId: resolvedMasterId,
      systemId: resolvedSystemId,
      deleted: false,
      is_deleted: false,
      deletedAt: null,
      deleted_at: null,
      deletedBy: null,
      deleted_by: null,
      status: previousStatus === "TRASHED" ? "Đang xử lý" : previousStatus,
      previousStatus: null,
      deleteReason: null
    };

    const aliasIdsRaw = Array.from(
      new Set(
        [
          stringId,
          recordData.id ? String(recordData.id) : null,
          recordData.systemId ? String(recordData.systemId) : null,
          recordData.contractId ? String(recordData.contractId) : null,
          recordData.authContractId ? String(recordData.authContractId) : null,
          resolvedMasterId,
          ...matchingBinRows.flatMap((row: any) => {
            let rowData: any = {};
            try {
              rowData = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
            } catch (error) {
              console.error("[TrashService] Unable to read recycle-bin alias during restore:", error);
            }
            return [row.id, row.originalId, rowData.id].filter(Boolean).map(String);
          })
        ].filter(Boolean) as string[]
      )
    );

    const aliasIds = aliasIdsRaw;
    const trashedRecordByAlias = new Map<string, any>();
    const storedRecordIds = new Set(
      SystemDataAccess.getAllRecords().map((record: any) => String(record.id))
    );
    for (const row of matchingBinRows) {
      try {
        const rowData = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
        for (const alias of [row.id, row.originalId, rowData.id].filter(Boolean)) {
          trashedRecordByAlias.set(String(alias), rowData);
        }
      } catch (error) {
        console.error("[TrashService] Unable to read recycle-bin record during restore:", error);
      }
    }
    debugLog("[TRASH DEBUG] List of associated alias IDs to restore and clean up:", aliasIds);

    for (const row of matchingBinRows) {
      db.prepare("DELETE FROM recycle_bin WHERE id = ?").run(row.id);
    }

    // Comprehensive cleanup from recycle_bin for all alias IDs and master ID
    db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ?").run(
      resolvedMasterId,
      resolvedMasterId,
      resolvedMasterId,
      resolvedMasterId
    );

    for (const aId of aliasIds) {
      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ?").run(
        aId,
        aId,
        aId,
        aId
      );

      // Restore record details specific to this loop alias ID
      const trashedAliasRecord = trashedRecordByAlias.get(aId) || restoredData;
      const activeRecord = {
        ...restoredData,
        ...trashedAliasRecord,
        id: aId,
        masterId: resolvedMasterId,
        systemId: resolvedSystemId,
        deleted: false,
        is_deleted: false,
        deletedAt: null,
        deleted_at: null,
        deletedBy: null,
        deleted_by: null,
        status: trashedAliasRecord.previousStatus || previousStatus,
        previousStatus: null,
        deleteReason: null
      };
      // Update erp_records
      if (storedRecordIds.has(aId) || aId === resolvedMasterId) {
        SystemDataAccess.saveRecord(activeRecord);
      }

      // Update or insert into cases table
      const caseName = activeRecord.title || activeRecord.description?.slice(0, 50) || `Hồ sơ ${aId}`;
      const client = activeRecord.client || "Chưa rõ";
      const fee = Number(activeRecord.feeAmount || activeRecord.revenue || 0);

      try {
        const caseExists = db.prepare("SELECT id FROM cases WHERE id = ?").get(aId);
        if (caseExists) {
          db.prepare(`
            UPDATE cases 
            SET name = ?, client = ?, fee = ?, is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL
            WHERE id = ?
          `).run(caseName, client, fee, aId);
          debugLog(`[TRASH DEBUG] Restored (updated is_deleted=0) in cases table for ID: ${aId}`);
        } else if (aId === resolvedMasterId) {
          db.prepare(`
            INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at, deleted_by, delete_reason) 
            VALUES (?, ?, ?, ?, 0, NULL, NULL, NULL)
          `).run(aId, caseName, client, fee);
          debugLog(`[TRASH DEBUG] Restored (inserted is_deleted=0) in cases table for ID: ${aId}`);
        }

        // Restore associated uploaded files. legal_documents has no case ownership columns in this schema.
        db.prepare("UPDATE files SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL WHERE case_id = ?").run(aId);
        debugLog(`[TRASH DEBUG] Restored associated files for ID: ${aId}`);

      } catch (caseErr) {
        console.error("[TrashService] Error updating cases and associated docs for restore:", caseErr);
      }

      // Sync with Firestore
      try {
        const domain = mapCategoryToDomain(activeRecord.category || activeRecord.practice_area);
        await syncRowToFirestore("erp_records", aId);
        await syncRowToFirestore(`${domain}_cases`, aId);
        await syncRowToFirestore("cases", aId);
        await deleteFromFirestore("recycle_bin", aId);
        debugLog(`[TRASH DEBUG] Synced restored ID ${aId} to Firestore.`);
      } catch (fsErr) {
        console.error("[TrashService] Firestore sync restore error:", fsErr);
      }
    }

    // Also ensure all related erp_records are marked active
    try {
      const allErp = SystemDataAccess.getAllRecords();
      for (const erp of allErp) {
        if (
          erp.id === resolvedMasterId ||
          erp.masterId === resolvedMasterId ||
          erp.systemId === resolvedSystemId ||
          erp.system_id === resolvedSystemId ||
          aliasIds.includes(String(erp.id))
        ) {
          const baseStatus = erp.status === "TRASHED" ? (erp.previousStatus || "Đang xử lý") : (erp.status || "Đang xử lý");
          SystemDataAccess.saveRecord({
            ...erp,
            deleted: false,
            is_deleted: false,
            deletedAt: null,
            deleted_at: null,
            deletedBy: null,
            deleted_by: null,
            status: baseStatus,
            previousStatus: null,
            deleteReason: null
          });
          const domain = mapCategoryToDomain(erp.category || erp.practice_area);
          await syncRowToFirestore("erp_records", String(erp.id));
          await syncRowToFirestore(`${domain}_cases`, String(erp.id));
        }
      }
    } catch (erpUpdErr) {}

    // Write audit log
    this.logAudit({
      action: "RESTORE_CASE",
      entityType: "erp_records",
      entityId: stringId,
      performedBy: performedBy,
      performedAt: now,
      reason: "Khôi phục hồ sơ từ thùng rác",
      result: "SUCCESS",
      details: { title: restoredData.title, client: restoredData.client, restoredStatus: restoredData.status }
    });

    debugLog(`[TRASH DEBUG] restore process completed successfully for ID: ${stringId}`);
    return restoredData;
  }

  /**
   * Permanent Delete (Recycle Bin / TRASHED -> PERMANENTLY_DELETED)
   */
  static async permanentDelete(id: string, performedBy: string): Promise<boolean> {
    const requestedId = String(id).trim();
    let stringId = requestedId;
    debugLog(`[TRASH DEBUG] permanentDelete called for ID: ${requestedId}, performedBy: ${performedBy}`);
    const now = new Date().toISOString();
    const allBinRows = db.prepare("SELECT * FROM recycle_bin").all() as any[];

    let binRow = db.prepare(`
      SELECT * FROM recycle_bin
      WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ? OR originalId = ?
      LIMIT 1
    `).get(requestedId, requestedId, requestedId, requestedId, requestedId) as any;
    if (!binRow) {
      binRow = allBinRows.find((row) => {
        let data: any = {};
        try { data = typeof row.data === "string" ? JSON.parse(row.data) : row.data || {}; } catch (e) {}
        return [row.id, row.master_id, row.masterId, row.systemId, row.originalId, data.id, data.masterId, data.systemId, data.contractId]
          .some(value => value !== undefined && value !== null && String(value).trim() === requestedId);
      });
    }

    let binData: any = {};
    if (binRow) {
      try { binData = typeof binRow.data === "string" ? JSON.parse(binRow.data) : binRow.data || {}; } catch (e) {}
    }
    const trashedRecord = SystemDataAccess.getAllRecords().find((record: any) => {
      const matchesId = [record.id, record.masterId, record.systemId, record.contractId, record.authContractId]
        .some(value => value !== undefined && value !== null && String(value).trim() === requestedId);
      return matchesId && (record.deleted === true || record.deleted === 1 || record.is_deleted === true || record.is_deleted === 1 || record.status === "TRASHED");
    });
    if (trashedRecord) {
      binData = { ...binData, ...trashedRecord };
      if (!binRow) {
        binRow = {
          id: trashedRecord.id || requestedId,
          master_id: trashedRecord.masterId || trashedRecord.systemId || requestedId,
          masterId: trashedRecord.masterId || trashedRecord.systemId || requestedId,
          systemId: trashedRecord.systemId || requestedId,
          originalId: trashedRecord.id || requestedId,
          original_table: "cases",
          data: JSON.stringify(trashedRecord)
        };
      }
    }

    if (!binRow) {
      throw new Error(`Không tìm thấy hồ sơ đã xóa mềm có mã hệ thống ${requestedId}.`);
    }

    const systemId = this.resolveSystemId(trashedRecord || binData, binRow.systemId || binRow.masterId || binRow.master_id || requestedId);
    stringId = binRow.original_table === "files" || binRow.original_table === "chat_channels"
      ? String(binRow.id)
      : systemId;

    if (binRow && binRow.original_table === "chat_channels") {
      let chanData: any = {};
      try {
        chanData = typeof binRow.data === "string" ? JSON.parse(binRow.data) : binRow.data;
      } catch (e) {}

      db.prepare("DELETE FROM chat_channels WHERE id = ?").run(stringId);
      db.prepare("DELETE FROM chat_channel_members WHERE channel_id = ?").run(stringId);
      db.prepare("DELETE FROM chat_messages WHERE channel_id = ?").run(stringId);
      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ? OR originalId = ?").run(stringId, systemId, systemId, systemId, stringId);

      this.logAudit({
        action: "PERMANENT_DELETE_CHAT_CHANNEL",
        entityType: "chat_channels",
        entityId: stringId,
        performedBy: performedBy,
        performedAt: now,
        reason: "Xóa vĩnh viễn kênh trò chuyện và toàn bộ lịch sử tin nhắn",
        result: "SUCCESS",
        details: chanData
      });

      try {
        await deleteFromFirestore("recycle_bin", String(binRow.id));
        await deleteFromFirestore("chat_channels", stringId);
      } catch (e) {}

      if (this.io) {
        try {
          this.io.emit("chat_channel_permanently_deleted", { id: stringId, systemId });
          this.io.emit("recycle_bin_updated", { action: "permanent_delete", id: systemId });
        } catch (e) {}
      }

      return true;
    }

    if (binRow && binRow.original_table === "files") {
      let fileData: any = {};
      try {
        fileData = typeof binRow.data === "string" ? JSON.parse(binRow.data) : binRow.data;
      } catch (e) {}

      const fileRow = db.prepare("SELECT path FROM files WHERE id = ?").get(stringId) as any;
      this.removeUploadedFile(fileRow?.path || fileData?.path);

      db.prepare("DELETE FROM files WHERE id = ?").run(stringId);
      db.prepare("DELETE FROM case_text WHERE file_id = ?").run(stringId);
      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ? OR originalId = ?").run(stringId, systemId, systemId, systemId, stringId);

      this.logAudit({
        action: "PERMANENT_DELETE_FILE",
        entityType: "files",
        entityId: stringId,
        performedBy: performedBy,
        performedAt: now,
        reason: "Xóa vĩnh viễn tệp tin khỏi hệ thống",
        result: "SUCCESS",
        details: fileData
      });

      await deleteFromFirestore("recycle_bin", String(binRow.id));
      return true;
    }

    // Fetch existing info for audit log and aliases before deletion.
    let existingInfo: any = trashedRecord || SystemDataAccess.getRecordById(stringId);
    if (!existingInfo) {
      existingInfo = SystemDataAccess.getAllRecords().find((record: any) =>
        [record.systemId, record.masterId, record.id].some(value => value && String(value).trim() === systemId)
      ) || null;
    }
    if (!existingInfo) existingInfo = binData;

    const resolvedMasterId = systemId;
    const matchingSystemRecords = SystemDataAccess.getAllRecords().filter((record: any) => {
      const recordSystemId = String(record.systemId ?? record.system_id ?? "").trim();
      return recordSystemId === systemId;
    });
    const aliasIdsRaw = Array.from(
      new Set(
        [
          requestedId,
          stringId,
          binRow.id ? String(binRow.id) : null,
          binRow.master_id ? String(binRow.master_id) : null,
          binRow.masterId ? String(binRow.masterId) : null,
          binRow.systemId ? String(binRow.systemId) : null,
          binRow.originalId ? String(binRow.originalId) : null,
          existingInfo?.id ? String(existingInfo.id) : null,
          existingInfo?.systemId ? String(existingInfo.systemId) : null,
          existingInfo?.masterId ? String(existingInfo.masterId) : null,
          existingInfo?.contractId ? String(existingInfo.contractId) : null,
          existingInfo?.authContractId ? String(existingInfo.authContractId) : null,
          resolvedMasterId,
          ...matchingSystemRecords.flatMap((record: any) => [
            record.id,
            record.masterId,
            record.master_id,
            record.contractId,
            record.authContractId
          ])
        ].filter(Boolean) as string[]
      )
    );
    const binRowIds = allBinRows.filter((row) => {
      let data: any = {};
      try { data = typeof row.data === "string" ? JSON.parse(row.data) : row.data || {}; } catch (e) {}
      const identities = [row.id, row.master_id, row.masterId, row.systemId, row.originalId, data.id, data.masterId, data.systemId, data.contractId]
        .filter(value => value !== undefined && value !== null)
        .map(value => String(value).trim());
      return identities.includes(systemId) || identities.some(value => aliasIdsRaw.includes(value));
    }).map(row => String(row.id));
    aliasIdsRaw.push(...binRowIds.filter(value => !aliasIdsRaw.includes(value)));
    debugLog(`[TRASH DEBUG] permanentDelete resolvedMasterId: ${resolvedMasterId}`);

    // Expand to include all possible prefix variations (e.g., HS-test-delete-1, test-delete-1, HS001, HS-001)
    const aliasIdsSet = new Set<string>();
    for (const idVal of aliasIdsRaw) {
      const cleanId = idVal.trim();
      aliasIdsSet.add(cleanId);
      if (cleanId.startsWith("HS-")) {
        aliasIdsSet.add(cleanId.substring(3));
        aliasIdsSet.add("HS" + cleanId.substring(3));
      } else if (cleanId.toUpperCase().startsWith("HS")) {
        const withoutHS = cleanId.substring(2);
        aliasIdsSet.add(withoutHS);
        if (withoutHS.startsWith("-")) {
          aliasIdsSet.add(withoutHS.substring(1));
        } else {
          aliasIdsSet.add("HS-" + withoutHS);
        }
      } else {
        aliasIdsSet.add(`HS-${cleanId}`);
        aliasIdsSet.add(`HS${cleanId}`);
      }
    }
    const aliasIds = Array.from(aliasIdsSet);
    debugLog("[TRASH DEBUG] List of associated alias IDs to physically delete:", aliasIds);
    const caseCodes = new Set<string>();
    for (const record of [existingInfo, ...matchingSystemRecords]) {
      for (const value of [record?.code, record?.caseCode, record?.case_code]) {
        if (value !== undefined && value !== null && String(value).trim()) caseCodes.add(String(value).trim());
      }
    }
    for (const aliasId of aliasIds) {
      const caseRow = db.prepare("SELECT code FROM cases WHERE id = ?").get(aliasId) as { code?: string } | undefined;
      if (caseRow?.code) caseCodes.add(String(caseRow.code).trim());
    }
    this.deleteCaseLinkedPaymentData(aliasIds, Array.from(caseCodes));
    this.redactCaseAuditEntries([...aliasIds, ...caseCodes]);

    for (const binId of binRowIds) {
      db.prepare("DELETE FROM recycle_bin WHERE id = ?").run(binId);
    }
    db.prepare("DELETE FROM recycle_bin WHERE master_id = ? OR masterId = ? OR systemId = ? OR originalId = ?")
      .run(systemId, systemId, systemId, systemId);

    // Delete all related records from recycle_bin table
    db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ?").run(
      resolvedMasterId,
      resolvedMasterId,
      resolvedMasterId,
      resolvedMasterId
    );

    for (const aId of aliasIds) {
      // Physical deletion from all relevant tables
      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ?").run(
        aId,
        resolvedMasterId,
        resolvedMasterId,
        resolvedMasterId
      );
      SystemDataAccess.deleteRecord(aId);
      db.prepare("DELETE FROM cases WHERE id = ?").run(aId);
      const attachedFiles = db.prepare("SELECT id, path FROM files WHERE case_id = ?").all(aId) as Array<{ id: string; path?: string }>;
      for (const file of attachedFiles) {
        this.removeUploadedFile(file.path);
        db.prepare("DELETE FROM case_text WHERE file_id = ?").run(file.id);
      }
      db.prepare("DELETE FROM files WHERE case_id = ?").run(aId);
      db.prepare("DELETE FROM court_schedule WHERE case_id = ?").run(aId);
      db.prepare("DELETE FROM splits WHERE case_id = ?").run(aId);
      db.prepare("DELETE FROM invoices WHERE case_id = ?").run(aId);
      db.prepare("DELETE FROM finance_transactions WHERE description LIKE ? OR description LIKE ?").run(
        `Doanh thu từ hồ sơ ${aId}:%`,
        `Ghi nhận doanh thu từ hồ sơ quét CCCD ${aId}:%`
      );

      // Sync deletion to Firestore
      try {
        await deleteFromFirestore("erp_records", aId);
        await deleteFromFirestore("recycle_bin", aId);
        if (existingInfo) {
          const domain = mapCategoryToDomain(existingInfo.category || existingInfo.practice_area);
          await deleteFromFirestore(`${domain}_cases`, aId);
        }
        await deleteFromFirestore("cases", aId);
      } catch (fsErr) {
        console.error("[TrashService] Firestore permanent delete sync error:", fsErr);
      }
    }

    db.prepare("DELETE FROM cases WHERE id = ?").run(resolvedMasterId);
    SystemDataAccess.deleteRecord(resolvedMasterId);

    // Write audit log
    this.logAudit({
      action: "PERMANENT_DELETE_CASE",
      entityType: "erp_records",
      entityId: "redacted",
      performedBy: performedBy,
      performedAt: now,
      reason: "Xóa vĩnh viễn hồ sơ khỏi hệ thống",
      result: "SUCCESS",
      details: { caseDataErased: true, deletedAliasCount: aliasIds.length }
    });

    debugLog(`[TRASH DEBUG] permanentDelete process completed successfully for ID: ${stringId}`);
    return true;
  }

  /**
   * Synchronizes soft-deleted items across tables (cases, erp_records) into recycle_bin
   */
  static async syncAndBackfillTrash() {
    if (this.isPurging) return;
    await this.cleanupExpired(30);
    if (this.isPurging) return;

    const seenIds = new Set<string>();
    const rememberIdentities = (...records: any[]) => {
      for (const identity of this.getIdentityValues(...records)) seenIds.add(identity);
    };
    const hasSeenIdentity = (...records: any[]) =>
      this.getIdentityValues(...records).some(identity => seenIds.has(identity));

    for (const row of db.prepare("SELECT * FROM recycle_bin").all() as any[]) {
      let data: any = {};
      try { data = typeof row.data === "string" ? JSON.parse(row.data) : row.data || {}; } catch (e) {}
      rememberIdentities(row, data);
    }

    // Check erp_records
    try {
      const allErp = SystemDataAccess.getAllRecords();
      for (const r of allErp) {
        if (r.deleted === true || r.deleted === 1 || r.status === "TRASHED" || (r as any).is_deleted === true || (r as any).is_deleted === 1) {
          const sId = String(r.id);
          if (!hasSeenIdentity(r)) {
            const delAt = r.deletedAt || (r as any).deleted_at || new Date().toISOString();
            const delBy = r.deletedBy || (r as any).deleted_by || "Quản trị viên";
            const delReason = r.deleteReason || (r as any).delete_reason || "Xóa hồ sơ";
            const prevStatus = r.previousStatus || "Đang xử lý";
            const resolvedMasterId = String(r.masterId || r.systemId || r.id || sId).trim();
            db.prepare(`
              INSERT OR REPLACE INTO recycle_bin (id, master_id, original_table, data, deleted_at, deleted_by, reason, previous_status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(sId, resolvedMasterId, "erp_records", JSON.stringify(r), delAt, delBy, delReason, prevStatus);
            rememberIdentities(r, { id: sId, masterId: resolvedMasterId });
          }
        }
      }
    } catch (erpErr) {
      console.error("[TrashService] syncAndBackfillTrash erp_records error:", erpErr);
    }

    // Check cases table
    try {
      const trashedCases = db.prepare("SELECT * FROM cases WHERE is_deleted = 1").all() as any[];
      for (const c of trashedCases) {
        const sId = String(c.id);
        if (!hasSeenIdentity(c)) {
          const caseData = {
            id: sId,
            title: c.name || `Hồ sơ ${sId}`,
            client: c.client || "Chưa rõ",
            feeAmount: c.fee || 0,
            status: "TRASHED",
            deletedAt: c.deleted_at || new Date().toISOString(),
            deletedBy: c.deleted_by || "Quản trị viên",
            deleteReason: c.delete_reason || "Xóa hồ sơ",
            practice_area: "tranh_tung"
          };
          db.prepare(`
            INSERT OR REPLACE INTO recycle_bin (id, master_id, original_table, data, deleted_at, deleted_by, reason, previous_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(sId, sId, "cases", JSON.stringify(caseData), c.deleted_at || new Date().toISOString(), c.deleted_by || "Quản trị viên", c.delete_reason || "Xóa hồ sơ", "Đang xử lý");
          rememberIdentities(c, caseData);
        }
      }
    } catch (e) {}

    // Check chat_channels table
    try {
      const trashedChannels = db.prepare("SELECT * FROM chat_channels WHERE is_deleted = 1").all() as any[];
      for (const ch of trashedChannels) {
        const sId = String(ch.id);
        if (!hasSeenIdentity(ch)) {
          const chanData = {
            id: sId,
            title: ch.name || `Kênh ${sId}`,
            name: ch.name,
            description: ch.description,
            is_private: ch.is_private,
            category: ch.category || "general",
            department: ch.department,
            branch: ch.branch,
            case_id: ch.case_id,
            status: "TRASHED",
            deletedAt: ch.deleted_at || new Date().toISOString(),
            deletedBy: ch.deleted_by || "Quản trị viên",
            deleteReason: ch.delete_reason || "Xóa kênh trò chuyện",
            previousStatus: "Hoạt động"
          };
          db.prepare(`
            INSERT OR REPLACE INTO recycle_bin (id, master_id, original_table, data, deleted_at, deleted_by, reason, previous_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(sId, sId, "chat_channels", JSON.stringify(chanData), ch.deleted_at || new Date().toISOString(), ch.deleted_by || "Quản trị viên", ch.delete_reason || "Xóa kênh trò chuyện", "Hoạt động");
          rememberIdentities(ch, chanData);
        }
      }
    } catch (chanErr) {}

    // Preserve standalone files in the same local recycle-bin source as cases and channels.
    try {
      const trashedFiles = db.prepare("SELECT * FROM files WHERE is_deleted = 1").all() as any[];
      for (const file of trashedFiles) {
        const fileId = String(file.id);
        if (hasSeenIdentity(file)) continue;
        const fileData = {
          ...file,
          id: fileId,
          title: file.filename || `Tệp ${fileId}`,
          filename: file.filename || "",
          case_id: file.case_id || "",
          path: file.path || "",
          status: "TRASHED",
          deletedAt: file.deleted_at || new Date().toISOString(),
          deletedBy: file.deleted_by || "Quản trị viên",
          deleteReason: file.delete_reason || "Xóa tệp"
        };
        db.prepare(`
          INSERT OR REPLACE INTO recycle_bin (id, original_table, data, deleted_at, deleted_by, reason, previous_status)
          VALUES (?, 'files', ?, ?, ?, ?, 'Hoạt động')
        `).run(fileId, JSON.stringify(fileData), fileData.deletedAt, fileData.deletedBy, fileData.deleteReason);
        rememberIdentities(file, fileData);
      }
    } catch (fileErr) {
      console.error("[TrashService] syncAndBackfillTrash files error:", fileErr);
    }
  }

  /**
   * Empty / purge all items in the recycle bin
   */
  static async emptyTrash(performedBy: string = "Quản trị viên") {
    if (this.isPurging) throw new Error("Thùng rác đang được dọn. Vui lòng thử lại sau.");
    await this.syncAndBackfillTrash();
    if (this.isPurging) throw new Error("Thùng rác đang được dọn. Vui lòng thử lại sau.");
    this.isPurging = true;

    try {
      const allBins = db.prepare("SELECT id, master_id, masterId, systemId, original_table, data FROM recycle_bin").all() as any[];
      const ids = new Set<string>();
      const sourceDataById = new Map<string, any>();
      const sourceTableById = new Map<string, string>();
      const cloudDeletes = new Set<string>();

      for (const item of allBins) {
        for (const value of [item.id, item.master_id, item.masterId, item.systemId]) {
          if (value) ids.add(String(value));
        }
        sourceTableById.set(String(item.id), String(item.original_table || "cases"));
        try {
          const data = typeof item.data === "string" ? JSON.parse(item.data) : item.data;
          if (data && typeof data === "object") sourceDataById.set(String(item.id), data);
          for (const value of [data?.id, data?.masterId, data?.systemId, data?.contractId, data?.authContractId]) {
            if (value) ids.add(String(value));
          }
        } catch {}
      }

      const addIds = (rows: any[]) => rows.forEach(row => row.id && ids.add(String(row.id)));
      addIds(db.prepare("SELECT id FROM cases WHERE is_deleted = 1").all() as any[]);
      addIds(db.prepare("SELECT id FROM files WHERE is_deleted = 1").all() as any[]);
      addIds(db.prepare("SELECT id FROM chat_channels WHERE is_deleted = 1").all() as any[]);
      addIds(db.prepare(`
        SELECT id FROM erp_records
        WHERE json_extract(data, '$.deleted') IN (1, true)
          OR json_extract(data, '$.is_deleted') IN (1, true)
          OR json_extract(data, '$.status') = 'TRASHED'
      `).all() as any[]);

      const attachedFilesStmt = db.prepare("SELECT id, path FROM files WHERE case_id = ? OR id = ?");
      const deleteTrashAliases = db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ? OR systemId = ?");

      // Finish local mutations before awaiting optional cloud sync, so a concurrent refresh cannot backfill stale rows.
      for (const id of ids) {
        const sourceTable = sourceTableById.get(id);
        const sourceData = sourceDataById.get(id) ?? {};
        const caseRow = db.prepare("SELECT code FROM cases WHERE id = ?").get(id) as { code?: string } | undefined;
        const isCase = sourceTable === "cases" || Boolean(caseRow) || Boolean(SystemDataAccess.getRecordById(id));
        if (isCase) {
          const codes = [sourceData.code, sourceData.caseCode, sourceData.case_code, caseRow?.code]
            .filter((value): value is string => typeof value === "string" && Boolean(value.trim()));
          this.deleteCaseLinkedPaymentData([id], codes);
          this.redactCaseAuditEntries([id, ...codes]);
        }

        const channelExists = db.prepare("SELECT id FROM chat_channels WHERE id = ?").get(id);
        if (sourceTable === "chat_channels" || channelExists) {
          db.prepare("DELETE FROM chat_channel_members WHERE channel_id = ?").run(id);
          db.prepare("DELETE FROM chat_messages WHERE channel_id = ?").run(id);
          db.prepare("DELETE FROM chat_channels WHERE id = ?").run(id);
        }

        if (sourceTable === "files") {
          const file = db.prepare("SELECT path FROM files WHERE id = ?").get(id) as { path?: string } | undefined;
          this.removeUploadedFile(file?.path || sourceData.path);
          db.prepare("DELETE FROM files WHERE id = ?").run(id);
          db.prepare("DELETE FROM case_text WHERE file_id = ?").run(id);
        }

        for (const file of attachedFilesStmt.all(id, id) as Array<{ id: string; path?: string }>) {
          this.removeUploadedFile(file.path);
          db.prepare("DELETE FROM case_text WHERE file_id = ?").run(file.id);
        }
        SystemDataAccess.deleteRecord(id);
        db.prepare("DELETE FROM cases WHERE id = ?").run(id);
        db.prepare("DELETE FROM files WHERE case_id = ? OR id = ?").run(id, id);
        db.prepare("DELETE FROM court_schedule WHERE case_id = ?").run(id);
        db.prepare("DELETE FROM recycle_bin WHERE id = ?").run(id);
        deleteTrashAliases.run(id, id, id, id);

        cloudDeletes.add(`recycle_bin\u0000${id}`);
        cloudDeletes.add(`erp_records\u0000${id}`);
        cloudDeletes.add(`cases\u0000${id}`);
        if (sourceTable === "files") cloudDeletes.add(`files\u0000${id}`);
        if (sourceTable === "chat_channels" || channelExists) cloudDeletes.add(`chat_channels\u0000${id}`);
        const domain = mapCategoryToDomain(sourceData.category || sourceData.practice_area);
        cloudDeletes.add(`${domain}_cases\u0000${id}`);
      }

      // Sweep any legacy orphaned soft-delete flags that were not represented by a recycle_bin row.
      for (const record of SystemDataAccess.getAllRecords()) {
        if (record.deleted === true || record.deleted === 1 || record.status === "TRASHED" || (record as any).is_deleted === true || (record as any).is_deleted === 1) {
          SystemDataAccess.deleteRecord(String(record.id));
        }
      }
      for (const row of db.prepare("SELECT id, path FROM files WHERE is_deleted = 1").all() as Array<{ id: string; path?: string }>) {
        this.removeUploadedFile(row.path);
        db.prepare("DELETE FROM case_text WHERE file_id = ?").run(row.id);
        db.prepare("DELETE FROM files WHERE id = ?").run(row.id);
      }
      for (const row of db.prepare("SELECT id FROM cases WHERE is_deleted = 1").all() as Array<{ id: string }>) {
        db.prepare("DELETE FROM cases WHERE id = ?").run(row.id);
      }
      for (const row of db.prepare("SELECT id FROM chat_channels WHERE is_deleted = 1").all() as Array<{ id: string }>) {
        db.prepare("DELETE FROM chat_channel_members WHERE channel_id = ?").run(row.id);
        db.prepare("DELETE FROM chat_messages WHERE channel_id = ?").run(row.id);
        db.prepare("DELETE FROM chat_channels WHERE id = ?").run(row.id);
      }

      db.prepare("DELETE FROM recycle_bin").run();
      this.io?.emit("recycle_bin_updated", { action: "empty_all" });
      this.logAudit({
        action: "EMPTY_RECYCLE_BIN",
        entityType: "recycle_bin",
        entityId: "all",
        performedBy,
        performedAt: new Date().toISOString(),
        reason: "Dọn sạch toàn bộ thùng rác hệ thống",
        result: "SUCCESS",
        details: { deletedCount: ids.size, itemsBeforePurge: allBins.length }
      });

      for (const key of cloudDeletes) {
        const [table, id] = key.split("\u0000");
        try {
          await deleteFromFirestore(table, id);
        } catch (syncError) {
          console.error("[TrashService] Failed to remove purged item from Firestore:", table, id, syncError);
        }
      }

      const remainingBin = (db.prepare("SELECT COUNT(*) AS count FROM recycle_bin").get() as { count: number }).count;
      const remainingCases = (db.prepare("SELECT COUNT(*) AS count FROM cases WHERE is_deleted = 1").get() as { count: number }).count;
      const remainingFiles = (db.prepare("SELECT COUNT(*) AS count FROM files WHERE is_deleted = 1").get() as { count: number }).count;
      const remainingChannels = (db.prepare("SELECT COUNT(*) AS count FROM chat_channels WHERE is_deleted = 1").get() as { count: number }).count;
      const remainingRecords = SystemDataAccess.getAllRecords().filter(record =>
        record.deleted === true || record.deleted === 1 || record.status === "TRASHED" || (record as any).is_deleted === true || (record as any).is_deleted === 1
      ).length;
      const remaining = remainingBin + remainingCases + remainingFiles + remainingChannels + remainingRecords;
      if (remaining !== 0) throw new Error(`Dọn rác chưa hoàn tất: còn ${remaining} trạng thái xóa mềm trong SQLite.`);
      return allBins.length;
    } finally {
      this.isPurging = false;
    }
  }

  /**
   * List all active items in the Recycle Bin
   */
  static async listTrash(searchQuery: string = ""): Promise<TrashItem[]> {
    // 1. Clean up expired items (> 30 days)
    await this.cleanupExpired(30);

    // 2. Fetch all records from recycle_bin table
    const binRows = db.prepare("SELECT * FROM recycle_bin ORDER BY deleted_at DESC").all() as any[];
    const allErpRecords = SystemDataAccess.getAllRecords();
    const erpRecordsByIdentity = new Map<string, any>();
    for (const record of allErpRecords) {
      for (const value of [record.id, record.masterId, record.systemId, record.contractId, record.authContractId]) {
        if (value !== undefined && value !== null && String(value).trim()) {
          erpRecordsByIdentity.set(String(value).trim(), record);
        }
      }
    }

    const itemsMap = new Map<string, TrashItem>();
    const seenEntityKeys = new Set<string>();

    for (const r of binRows) {
      try {
        const parsed = typeof r.data === "string" ? JSON.parse(r.data) : (r.data || {});
        const stringId = String(r.id);
        const isCaseRecord = r.original_table !== "files" && r.original_table !== "chat_channels";

        let masterId: string;
        if (!isCaseRecord) {
          masterId = stringId;
        } else {
          const resolved = this.resolveMasterId(parsed, r.masterId || r.master_id || r.systemId || stringId);
          masterId = this.ensureHsPrefix(resolved, parsed);
        }

        const sourceRecord = isCaseRecord
          ? [parsed.systemId, parsed.masterId, parsed.id, parsed.contractId, r.systemId, r.master_id, masterId]
              .map(value => value === undefined || value === null ? "" : String(value).trim())
              .map(value => erpRecordsByIdentity.get(value))
              .find(Boolean)
          : null;
        const systemId = isCaseRecord
          ? this.resolveSystemId(sourceRecord || parsed, r.systemId || r.system_id || r.master_id || masterId)
          : stringId;
        const stableItemId = isCaseRecord ? systemId : stringId;
        if (seenEntityKeys.has(stableItemId)) continue;
        seenEntityKeys.add(stableItemId);

        itemsMap.set(stableItemId, {
          id: stableItemId,
          systemId,
          originalTable: r.original_table || "cases",
          data: { ...parsed, id: parsed.id || masterId, masterId, systemId },
          deletedAt: r.deleted_at || parsed.deletedAt || new Date().toISOString(),
          deletedBy: r.deleted_by || parsed.deletedBy || "Chưa rõ",
          reason: r.reason || parsed.deleteReason || "Xóa hồ sơ",
          previousStatus: r.previous_status || parsed.previousStatus || "Đang xử lý"
        });
      } catch (err) {
        console.error("[TrashService] Error parsing recycle_bin row:", err);
      }
    }

    // 3. Also check cases table for any rows with is_deleted = 1
    try {
      const trashedCases = db.prepare("SELECT * FROM cases WHERE is_deleted = 1").all() as any[];
      for (const c of trashedCases) {
        const stringId = String(c.id);
        const masterId = this.ensureHsPrefix(stringId, c);
        const systemId = this.resolveSystemId(c, stringId);
        if (seenEntityKeys.has(systemId)) continue;
        seenEntityKeys.add(systemId);

        const caseData = {
          id: masterId,
          masterId: masterId,
          systemId,
          title: c.name || `Hồ sơ ${masterId}`,
          client: c.client || "Chưa rõ",
          feeAmount: c.fee || 0,
          status: "TRASHED",
          deletedAt: c.deleted_at || new Date().toISOString(),
          deletedBy: c.deleted_by || "Chưa rõ",
          deleteReason: c.delete_reason || "Xóa hồ sơ",
          practice_area: "tranh_tung"
        };
        itemsMap.set(systemId, {
          id: systemId,
          systemId,
          originalTable: "cases",
          data: caseData,
          deletedAt: c.deleted_at || new Date().toISOString(),
          deletedBy: c.deleted_by || "Chưa rõ",
          reason: c.delete_reason || "Xóa hồ sơ",
          previousStatus: "Đang xử lý"
        });
      }
    } catch (casesQueryErr) {}

    // 4. Also check chat_channels table for any rows with is_deleted = 1
    try {
      const trashedChannels = db.prepare("SELECT * FROM chat_channels WHERE is_deleted = 1").all() as any[];
      for (const ch of trashedChannels) {
        const stringId = String(ch.id);
        if (seenEntityKeys.has(stringId)) continue;
        seenEntityKeys.add(stringId);

        const chanData = {
          id: stringId,
          title: ch.name || `Kênh ${stringId}`,
          name: ch.name,
          description: ch.description,
          is_private: ch.is_private,
          category: ch.category || "general",
          department: ch.department,
          branch: ch.branch,
          case_id: ch.case_id,
          status: "TRASHED",
          deletedAt: ch.deleted_at || new Date().toISOString(),
          deletedBy: ch.deleted_by || "Chưa rõ",
          deleteReason: ch.delete_reason || "Xóa kênh trò chuyện",
          previousStatus: "Hoạt động"
        };
        itemsMap.set(stringId, {
          id: stringId,
          originalTable: "chat_channels",
          data: chanData,
          deletedAt: ch.deleted_at || new Date().toISOString(),
          deletedBy: ch.deleted_by || "Chưa rõ",
          reason: ch.delete_reason || "Xóa kênh trò chuyện",
          previousStatus: "Hoạt động"
        });
      }
    } catch (chanErr) {}

    // Recover files whose recycle-bin row was lost while their SQLite soft-delete flag remains set.
    try {
      const trashedFiles = db.prepare("SELECT * FROM files WHERE is_deleted = 1").all() as any[];
      for (const file of trashedFiles) {
        const stringId = String(file.id);
        if (seenEntityKeys.has(stringId)) continue;
        seenEntityKeys.add(stringId);
        const fileData = {
          ...file,
          id: stringId,
          title: file.filename || `Tệp ${stringId}`,
          filename: file.filename || "",
          case_id: file.case_id || "",
          status: "TRASHED",
          deletedAt: file.deleted_at || new Date().toISOString(),
          deletedBy: file.deleted_by || "Chưa rõ",
          deleteReason: file.delete_reason || "Xóa tệp"
        };
        itemsMap.set(stringId, {
          id: stringId,
          originalTable: "files",
          data: fileData,
          deletedAt: fileData.deletedAt,
          deletedBy: fileData.deletedBy,
          reason: fileData.deleteReason,
          previousStatus: "Hoạt động"
        });
      }
    } catch (fileQueryErr) {
      console.error("[TrashService] listTrash files query error:", fileQueryErr);
    }

    let items = Array.from(itemsMap.values());
    items.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      items = items.filter(it => 
        it.id.toLowerCase().includes(q) ||
        (it.data?.title || "").toLowerCase().includes(q) ||
        (it.data?.client || "").toLowerCase().includes(q)
      );
    }

    debugLog(`[TrashService] Returning ${items.length} trash items`);
    return items;
  }
}

export default TrashService;
