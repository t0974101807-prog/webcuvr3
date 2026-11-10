import { Router } from "express";
import { auth, checkResourceAccess, getAccountType, hasUniqueCustomerName, requirePermission, requireResourceAccess, requireRoles } from "../../middleware/auth";
import db from "../../db/database";
import bcrypt from "bcrypt";
import { generateOneTimePassword } from "../../utils/initialCredentials";
import { mapRoleToDb } from "../../utils/role";
import { paymentService } from "../payment/payment.service";
import { syncRowToFirestore, deleteFromFirestore } from "../../db/firestore-sync";
import { TrashService } from "../../services/trash.service";
import { SystemDataAccess, mapCategoryToDomain } from "../../system/data-access/SystemDataAccess";
import {
  extractStoredCaseCodes,
  getNextLitigationSequence,
  persistCaseCodeIfColumnExists,
  withLitigationCodeAllocation
} from "./litigationCode";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import { matchesClientRecord } from "../../utils/clientRecordLink";
import { canViewNotification } from "./notificationAudience";
import { getCaseProgressSummary, isCaseCompletionStatus } from "./caseProgress";
import { parseCaseSplitInput } from "./caseSplitInput";
import { getCanonicalCaseCode } from "../../utils/formatCaseCode";
import { resolveCaseIdentity } from "../../utils/caseIdentity";
import { resolveEventCaseLink } from "../../utils/eventCaseLink";
import { createUniqueSystemId, isCanonicalSystemId, normalizeRecordIdentity } from "../../utils/recordIdentity";
import { normalizeBranchName } from "../../utils/branch";
import { summarizeAccessibleUnreadMessages } from "./unreadMessages";
import { requireAuditLogAccess, requireInternalAccountAccess } from "./auditLogAccess";
import {
  getEventWorkReportAvailableAt,
  getEventWorkReportDueAt,
  isEventWorkReportLate,
} from "./eventWorkReportDeadline";

function encodeCursor(obj: any): string {
  return Buffer.from(JSON.stringify(obj)).toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodeCursor(str: string): any {
  try {
    const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
  } catch (e) {
    return null;
  }
}

function isAssignedToUser(record: any, userName: string | undefined): boolean {
  if (!record || !userName) return false;
  const relatedStaff = Array.isArray(record.relatedStaff) ? record.relatedStaff : [];
  return record.mainAssignee === userName ||
    record.partner === userName ||
    relatedStaff.includes(userName);
}

const router = Router();
const checkFinancePermission = requirePermission("manageFinance");

function filterRecordsForUser(records: any[], currentUser: any) {
  if (!currentUser || !Array.isArray(records)) return records;
  const allowNameFallback = hasUniqueCustomerName(currentUser);
  return records.filter((record: any) =>
    checkResourceAccess(currentUser, "record", String(record.id || ""), { allowNameFallback })
  );
}

function normalizeIdentityLookup(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

function normalizeIdentityDate(value: unknown): string {
  const text = String(value || "").trim();
  const dayFirst = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  if (dayFirst) return `${dayFirst[3]}${dayFirst[2].padStart(2, "0")}${dayFirst[1].padStart(2, "0")}`;
  const yearFirst = text.match(/^(\d{4})[/. -](\d{1,2})[/. -](\d{1,2})$/);
  if (yearFirst) return `${yearFirst[1]}${yearFirst[2].padStart(2, "0")}${yearFirst[3].padStart(2, "0")}`;
  return normalizeIdentityLookup(text);
}

function requireCaseCreationPermission(req: any, res: any, next: any) {
  const user = req.user || req.session?.user;
  const mappedRole = mapRoleToDb(user?.role);
  try {
    const permissions = db.prepare(
      "SELECT editAllRecords, editPersonalRecords FROM role_permissions WHERE role = ?",
    ).get(mappedRole) as { editAllRecords?: number; editPersonalRecords?: number } | undefined;
    if (permissions?.editAllRecords || permissions?.editPersonalRecords) {
      req.caseCreationPermissions = {
        canEditAll: Boolean(permissions.editAllRecords),
        canEditPersonal: Boolean(permissions.editPersonalRecords),
      };
      return next();
    }
    return res.status(403).json({ error: "Bạn không có quyền tạo hồ sơ vụ án mới." });
  } catch (error) {
    console.error("[Authorization] Failed to verify case creation permission:", error);
    return res.status(503).json({ error: "Không thể xác minh quyền tạo hồ sơ." });
  }
}

router.get("/internal-messages/:id", requireInternalAccountAccess, requireResourceAccess("chat", "id"), (req: any, res: any) => {
  try {
    const messages = db.prepare('SELECT * FROM record_messages WHERE record_id = ? ORDER BY created_at ASC').all(req.params.id);
    res.json(messages);
  } catch(e: any) {
    res.status(500).json({error: e.message});
  }
});

router.get("/internal-unread", requireInternalAccountAccess, (req: any, res: any) => {
  try {
    const userName = req.user.name || req.user.username;
    
    // We get all unread internal messages where sender is NOT the current user
    const unreadMessages = db.prepare('SELECT * FROM record_messages WHERE is_read = 0 AND sender_name != ?').all(userName) as any[];
    const summary = summarizeAccessibleUnreadMessages(
      unreadMessages,
      (recordId) => checkResourceAccess(req.user, "record", recordId),
    );
    res.json(summary);
  } catch(e: any) {
    res.status(500).json({error: e.message});
  }
});

router.get("/unread-chats", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    if (getAccountType(user) !== "INTERNAL") {
      return res.status(403).json({ error: "Chỉ tài khoản nội bộ được xem thống kê tin nhắn." });
    }
    const userRole = user.role;
    const userName = user.name || user.username;

    // We can gather visitor_ids that this user is responsible for.
    let unreadCount = 0;

    const mappedRole = mapRoleToDb(userRole);
    const permissions = db.prepare("SELECT viewAllRecords FROM role_permissions WHERE role = ?").get(mappedRole) as { viewAllRecords?: number } | undefined;
    if (mappedRole === "admin" || permissions?.viewAllRecords) {
      const q = db.prepare('SELECT COUNT(*) as count FROM live_messages WHERE sender_type = ? AND is_read = 0').get('visitor') as {count: number};
      unreadCount = q.count;
    } else {
      // Find cases assigned to this user
      const records = SystemDataAccess.getAllRecords().map(r => ({ data: JSON.stringify(r) }));
      const userCaseIds: string[] = [];
      records.forEach((r: any) => {
        try {
          const data = JSON.parse(r.data);
          if (data.mainAssignee === userName || data.partner === userName) {
            userCaseIds.push(data.systemId || data.id);
          }
        } catch(e) {}
      });

      if (userCaseIds.length > 0) {
        // Find clients associated with these caseIds
        const placeholders = userCaseIds.map(() => '?').join(',');
        const clients = db.prepare(`SELECT username, id FROM users WHERE role = 'client' AND case_id IN (${placeholders})`).all(...userCaseIds);
        
        let visitorIds = clients.map((c: any) => c.username || `client_${c.id}`);
        
        if (visitorIds.length > 0) {
          const vPlaceholders = visitorIds.map(() => '?').join(',');
          const q = db.prepare(`SELECT COUNT(*) as count FROM live_messages WHERE sender_type = ? AND is_read = 0 AND visitor_id IN (${vPlaceholders})`).get('visitor', ...visitorIds) as {count: number};
          unreadCount = q.count;
        }
      }
    }

    res.json({ unread: unreadCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});


const createCaseHandler = async (req: any, res: any) => {
  const currentUser = req.user || req.session?.user;
  const userRole = currentUser?.role;
  const userName = currentUser?.name || currentUser?.username;
  const mappedRole = mapRoleToDb(userRole);
  const claimedAccountType = String(currentUser?.account_type || currentUser?.accountType || '').toUpperCase();
  const roleAccountType = getAccountType(userRole);
  const accountType = roleAccountType === 'CUSTOMER' || roleAccountType === 'PARTNER'
    ? roleAccountType
    : claimedAccountType || roleAccountType;
  if (accountType === 'CUSTOMER' || accountType === 'PARTNER') {
    return res.status(403).json({ error: "Tài khoản khách hàng/đối tác không được tạo hồ sơ ERP nội bộ." });
  }
  const p = db.prepare(`SELECT editAllRecords, editPersonalRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
  const canEditAll = !!p?.editAllRecords;
  const canEditPersonal = !!p?.editPersonalRecords;
  const canCreate = canEditAll || canEditPersonal;
  if (!canCreate) {
    return res.status(403).json({ error: "Bạn không có quyền tạo hồ sơ vụ án mới" });
  }

  const { name, title, client, fee, revenue } = req.body;
  const requestedId = req.body.id ? String(req.body.id).trim() : "";
  const caseName = name || title || "Hồ sơ mới";
  const caseFee = Number(fee || revenue || 0);
  const allRecords = SystemDataAccess.getAllRecords();
  const existingRecord = requestedId ? SystemDataAccess.getRecordById(requestedId) : null;
  const existing = requestedId ? db.prepare("SELECT id FROM cases WHERE id = ?").get(requestedId) : null;
  if ((existing || existingRecord) && !canEditAll
    && (!canEditPersonal || !existingRecord || !isAssignedToUser(existingRecord, userName))) {
    return res.status(403).json({ error: "Bạn không có quyền cập nhật hồ sơ này." });
  }
  const otherRecords = allRecords.filter((record: any) => String(record.id) !== requestedId);
  const requestedSystemId = String(req.body.systemId || "").trim();
  if (isCanonicalSystemId(requestedSystemId) && otherRecords.some((record: any) =>
    [record.systemId, record.system_id, record.id]
      .some((value) => String(value ?? "").trim() === requestedSystemId)
  )) {
    return res.status(409).json({ error: "Mã hệ thống đã tồn tại." });
  }
  const systemId = isCanonicalSystemId(existingRecord?.systemId)
    ? existingRecord.systemId
    : isCanonicalSystemId(requestedSystemId)
      ? requestedSystemId
      : createUniqueSystemId(otherRecords);
  const id = requestedId && (existing || existingRecord) ? requestedId : systemId;

  if (existing) {
    db.prepare(`
      UPDATE cases 
      SET name = ?, client = ?, fee = ?, is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL 
      WHERE id = ?
    `).run(caseName, client || "Khách hàng", caseFee, id);
  } else {
    db.prepare(`
      INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at, deleted_by, delete_reason) 
      VALUES (?, ?, ?, ?, 0, NULL, NULL, NULL)
    `).run(id, caseName, client || "Khách hàng", caseFee);
  }

  db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ? OR masterId = ?").run(id, id, id);

  // Dynamic real-time database synchronization with erp_records
  try {
    const clientUser = db.prepare("SELECT name FROM users WHERE id = ?").get(client) as any;
    const clientName = clientUser ? clientUser.name : (client || "Khách hàng");
    const todayStr = new Date().toLocaleDateString("vi-VN");
    const erpData = {
      id: id,
      systemId,
      masterId: id,
      contractId: req.body.contractId || `HD-${id.slice(0, 8).toUpperCase()}`,
      title: caseName,
      client: clientName,
      mainAssignee: canEditAll ? "Quản trị viên" : userName,
      status: "Đang xử lý",
      priority: "Bình thường",
      deadline: "28/12/2026",
      date: todayStr,
      type: "Dân sự",
      revenue: caseFee,
      category: "Dân sự",
      deleted: false,
      is_deleted: false,
      deletedAt: null,
      deleted_at: null,
      deletedBy: null,
      deleted_by: null,
      deleteReason: null
    };
    SystemDataAccess.saveRecord(erpData);
    await syncRowToFirestore("cases", id);
    await syncRowToFirestore("litigation_cases", id);
    try {
      await deleteFromFirestore("recycle_bin", id);
    } catch (e) {}
  } catch (err) {
    console.error("Error syncing new case to erp_records:", err);
  }

  res.json({ success: true, id, data: { id, name: caseName } });
};

router.post("/case", requireInternalAccountAccess, requireCaseCreationPermission, createCaseHandler);
router.post("/cases", requireInternalAccountAccess, requireCaseCreationPermission, createCaseHandler);

router.get("/cases", auth, (req: any, res: any) => {
  try {
    const currentUser = req.user || req.session?.user;
    const userRole = currentUser?.role;
    const userId = String(currentUser?.id || "");
    const userName = currentUser?.name || currentUser?.username;

    const trashedIds = new Set(
      (db.prepare("SELECT id FROM recycle_bin").all() as any[]).map((r: any) => String(r.id))
    );

    let cases = (db.prepare(`SELECT * FROM cases WHERE is_deleted = 0 OR is_deleted IS NULL`).all() as any[]).filter(
      (c: any) => !trashedIds.has(String(c.id)) && c.is_deleted !== 1 && c.is_deleted !== true
    );

    const mappedUserRole = mapRoleToDb(userRole);
    const isAdminGroup = mappedUserRole === 'admin';
    const permissions = db.prepare(
      "SELECT viewAllRecords, viewPersonalRecords FROM role_permissions WHERE role = ?",
    ).get(mappedUserRole) as { viewAllRecords?: number; viewPersonalRecords?: number } | undefined;
    const accountType = getAccountType(currentUser);

    if (accountType === "CUSTOMER") {
      const clientRecords = SystemDataAccess.getAllRecords()
        .filter((record: any) => matchesClientRecord(record, currentUser));
      const clientCaseIds = new Set(
        clientRecords.map((record: any) => String(record.id || record.systemId)),
      );
      cases = cases.filter((record: any) =>
        clientCaseIds.has(String(record.id))
        || String(record.client) === String(currentUser?.name || userId)
      );
    } else if (accountType === "PARTNER") {
      const assignedRecords = SystemDataAccess.getAllRecords().filter((record: any) =>
        isAssignedToUser(record, userName)
      );
      const assignedCaseIds = new Set(
        assignedRecords.map((record: any) => String(record.id || record.systemId)),
      );
      cases = cases.filter((record: any) => assignedCaseIds.has(String(record.id)));
    } else if (
      !isAdminGroup
      && !permissions?.viewAllRecords
      && mappedUserRole !== "admin"
    ) {
      if (permissions?.viewPersonalRecords) {
        const assignedRecords = SystemDataAccess.getAllRecords().filter((record: any) =>
          isAssignedToUser(record, userName)
        );
        const assignedCaseIds = new Set(
          assignedRecords.map((record: any) => String(record.id || record.systemId)),
        );
        cases = cases.filter((record: any) => assignedCaseIds.has(String(record.id)));
      } else {
        cases = [];
      }
    }

    res.json(cases);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/split", checkFinancePermission, (req: any, res: any) => {
  const split = parseCaseSplitInput(req.body);
  if (!split) {
    return res.status(422).json({ success: false, error: "Thông tin phân bổ hồ sơ không hợp lệ." });
  }
  const caseExists = db.prepare("SELECT 1 FROM cases WHERE id = ?").get(split.caseId);
  const employeeExists =
    db.prepare("SELECT 1 FROM employees WHERE id = ?").get(split.employeeId)
    || db.prepare("SELECT 1 FROM users WHERE CAST(id AS TEXT) = ?").get(split.employeeId);
  if (!caseExists || !employeeExists) {
    return res.status(404).json({ success: false, error: "Không tìm thấy hồ sơ hoặc nhân sự được phân bổ." });
  }
  db.prepare(`INSERT INTO splits (case_id, employee_id, percent) VALUES (?,?,?)`)
    .run(split.caseId, split.employeeId, split.percent);
  return res.json({ success: true });
});

router.get("/revenue", checkFinancePermission, (req: any, res: any) => {
  const trashedIds = new Set(
    (db.prepare("SELECT id FROM recycle_bin").all() as any[]).map((r: any) => String(r.id))
  );
  const rows: any[] = (db.prepare(`SELECT id, fee FROM cases`).all() as any[]).filter(
    (r: any) => !trashedIds.has(String(r.id))
  );
  let total = 0;
  rows.forEach(r => total += (Number(r.fee) || 0));
  res.json({ revenue: total });
});

router.get("/record-types", auth, (req: any, res: any) => {
  try {
    const types = db.prepare(`SELECT * FROM record_types ORDER BY active DESC, type_name ASC`).all();
    res.json(types);
  } catch(e) {
    console.error("Error in /record-types:", e);
    res.status(500).json({error: "Server error"});
  }
});

router.post("/record-types", requirePermission('manageWeb'), (req: any, res: any) => {
  const { type_code, type_name, description, display_color, active } = req.body;
  const result = db.prepare(`INSERT INTO record_types (type_code, type_name, description, display_color, active) VALUES (?, ?, ?, ?, ?)`).run(type_code, type_name, description, display_color, active === undefined ? 1 : active);
  res.json({ success: true, id: result.lastInsertRowid });
});

router.put("/record-types/:id", requirePermission('manageWeb'), (req: any, res: any) => {
  const { type_code, type_name, description, display_color, active } = req.body;
  db.prepare(`UPDATE record_types SET type_code=?, type_name=?, description=?, display_color=?, active=? WHERE id=?`).run(type_code, type_name, description, display_color, active, req.params.id);
  res.json({ success: true });
});

router.delete("/record-types/:id", requirePermission('manageWeb'), (req: any, res: any) => {
  db.prepare(`DELETE FROM record_types WHERE id=?`).run(req.params.id);
  res.json({ success: true });
});

router.get("/erp-records/all", auth, (req: any, res: any) => {
  try {
    const currentUser = req.user || req.session?.user;
    const records = filterRecordsForUser(SystemDataAccess.getAllRecords(), currentUser);
    res.json({
      success: true,
      data: records
    });
  } catch(e: any) {
    console.error("GET erp-records/all error:", e);
    res.status(500).json({ error: "Server error: " + e.message });
  }
});

router.get("/erp-records/identity-candidates", requireInternalAccountAccess, (req: any, res: any) => {
  try {
    const idNumber = normalizeIdentityLookup(String(req.query.idNumber || "").slice(0, 40));
    const name = normalizeIdentityLookup(String(req.query.name || "").slice(0, 160));
    const dob = normalizeIdentityDate(String(req.query.dob || "").slice(0, 32));
    if (!idNumber && !(name && dob)) {
      return res.status(400).json({ success: false, error: "Cần có số CCCD hoặc cả họ tên và ngày sinh để đối chiếu." });
    }

    const currentUser = req.user || req.session?.user;
    const accessibleRecords = filterRecordsForUser(SystemDataAccess.getAllRecords(), currentUser);
    const matches = accessibleRecords.filter((record: any) => {
      const details = record.contractDetails || {};
      const recordId = normalizeIdentityLookup(
        record.clientIdCard || details.customerIdCard || details.obligorIdCard || "",
      );
      if (idNumber && recordId === idNumber) return true;
      const recordName = normalizeIdentityLookup(record.clientName || record.client || record.name || "");
      const recordDob = normalizeIdentityDate(record.clientDob || record.dob || "");
      return Boolean(name && dob) && name === recordName && dob === recordDob;
    });

    if (matches.length > 1) {
      return res.status(409).json({ success: false, error: "Thông tin khớp với nhiều hồ sơ; cần rà soát thủ công trước khi tiếp tục." });
    }

    const data = matches.map((record: any) => ({
      id: String(record.id || ""),
      code: String(record.code || record.systemId || ""),
      clientName: String(record.clientName || record.client || record.name || ""),
      clientIdCard: String(record.clientIdCard || record.contractDetails?.customerIdCard || record.contractDetails?.obligorIdCard || ""),
      clientDob: String(record.clientDob || record.dob || ""),
    }));
    res.json({ success: true, data });
  } catch (error) {
    console.error("GET erp-records/identity-candidates error:", error);
    res.status(500).json({ success: false, error: "Không thể đối chiếu thông tin CCCD với hồ sơ hiện có." });
  }
});

router.get("/erp-records", auth, (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username;
    const currentUser = req.user || req.session?.user;
    const isInternalUser = getAccountType(currentUser) === "INTERNAL";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT viewAllRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const canViewAll = p?.viewAllRecords || mappedRole === 'admin';

    const includeTrashed = req.query.includeTrashed === 'true' || req.query.status === 'TRASHED';

    const cursorStr = req.query.cursor as string;
    let cursorPayload: any = null;
    if (cursorStr) {
      cursorPayload = decodeCursor(cursorStr);
    }

    const limitVal = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));

    const { records: federatedRecords, nextCursor, hasNextPage } = SystemDataAccess.queryFederated({
      category: req.query.category as string,
      search: (req.query.q || req.query.search) as string,
      branch: req.query.branch as string,
      mainAssignee: req.query.mainAssignee as string,
      status: req.query.status as string,
      priority: req.query.priority as string,
      activeTab: req.query.activeTab as string,
      includeTrashed,
      canViewAll: isInternalUser && canViewAll,
      userName,
      recordAccessFilter: !isInternalUser
        ? (record) => checkResourceAccess(currentUser, "record", String(record.id || ""))
        : undefined,
      sortBy: (req.query.sortBy || "newest") as string,
      limit: limitVal,
      cursorPayload
    });
    const records = filterRecordsForUser(federatedRecords, currentUser);

    res.json({
      success: true,
      data: records,
      pagination: {
        limit: limitVal,
        nextCursor,
        hasNextPage
      }
    });
  } catch(e: any) {
    console.error("GET erp-records error:", e);
    res.status(500).json({error: "Server error: " + e.message});
  }
});

router.get("/erp-records/detail", auth, (req: any, res: any) => {
  try {
    const currentUser = req.user || req.session?.user || null;
    const isExternalUser = currentUser && getAccountType(currentUser) !== "INTERNAL";

    const id = req.query.id;
    if (!id) return res.status(400).json({error: "Missing id"});
    
    const defaultData: any[] = [];
    defaultData.forEach(r => {
      db.prepare(`INSERT OR IGNORE INTO erp_records (id, data) VALUES (?, ?)`).run(r.id, JSON.stringify(r));
    });

    const normalize = (s: string) => s ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s/g, '').toLowerCase() : '';
    const searchId = normalize(id);

    const allRecords = SystemDataAccess.getAllRecords();
    const identityMatch = resolveCaseIdentity(allRecords, String(id));
    if (identityMatch.status === "ambiguous") {
      return res.status(409).json({ error: "Identifier matches multiple records." });
    }
    if (identityMatch.status === "found") {
      const parsed = identityMatch.record;
      const clientOwned = checkResourceAccess(currentUser, "record", String(parsed.id || id));
      if (!isExternalUser || clientOwned) return res.json([parsed]);
    }

    const rows = allRecords.map(r => ({ data: JSON.stringify(r) }));
    let foundRecords: any[] = [];
    for (const row of rows) {
      if (!row.data) continue;
      const parsed = JSON.parse(row.data);
      const matches = (
        normalize(parsed.id) === searchId ||
        normalize(parsed.systemId) === searchId ||
        normalize(parsed.contractId) === searchId ||
        normalize(parsed.authContractId) === searchId ||
        normalize(parsed.clientIdCard) === searchId ||
        normalize(parsed.contractDetails?.customerIdCard) === searchId ||
        normalize(parsed.contractDetails?.obligorIdCard) === searchId ||
        parsed.id === id || 
        parsed.systemId === id ||
        parsed.contractId === id ||
        parsed.clientIdCard === id ||
        parsed.contractDetails?.customerIdCard === id ||
        parsed.contractDetails?.obligorIdCard === id
      );
      if (!matches) continue;

      if (isExternalUser) {
        const clientOwned = checkResourceAccess(currentUser, "record", String(parsed.id || id));
        if (clientOwned) foundRecords.push(parsed);
      } else {
        foundRecords.push(parsed);
      }
    }

    if (foundRecords.length > 0) {
      res.json(foundRecords);
    } else {
      res.status(404).json({error: "Record not found"});
    }
  } catch(e) {
    console.error("QR Lookup Error:", e);
    res.status(500).json({error: "Server error"});
  }
});

router.post("/erp-records", requireInternalAccountAccess, async (req: any, res: any) => {
  try {
    const currentUser = req.user || req.session?.user;
    const userRole = currentUser?.role;
    const userName = currentUser?.name || currentUser?.username;
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT editAllRecords, editPersonalRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const canEditAll = !!p?.editAllRecords;
    const canEditPersonal = !!p?.editPersonalRecords;

    const { id, data } = req.body;
    const requestedRecordId = id || data?.id;
    const isLitigationRecord = String(data?.practice_area || data?.module || "").toLowerCase() === "tranh_tung" || String(data?.caseType || "").toLowerCase().includes("tranh tụng") || String(data?.caseType || "").toLowerCase().includes("tranh tung");
    const existing = requestedRecordId ? SystemDataAccess.getRecordById(requestedRecordId) : null;
    const existingRecord = existing;
    const legacyExisting = requestedRecordId ? db.prepare("SELECT id FROM erp_records WHERE id = ?").get(requestedRecordId) : null;
    const allRecords = SystemDataAccess.getAllRecords();
    const otherRecords = allRecords.filter((record: any) => String(record.id) !== String(requestedRecordId));
    const normalizedData = normalizeRecordIdentity(data || {});
    const submittedSystemId = normalizedData.systemId;
    const currentSystemId = normalizeRecordIdentity(existing || {}).systemId;
    const candidateSystemId = isCanonicalSystemId(currentSystemId)
      ? currentSystemId
      : isCanonicalSystemId(submittedSystemId)
        ? submittedSystemId
        : null;
    if (candidateSystemId && otherRecords.some((record: any) =>
      [record.systemId, record.system_id, record.id]
        .some((value) => String(value ?? "").trim() === candidateSystemId)
    )) {
      return res.status(409).json({ error: "Mã hệ thống đã tồn tại. Vui lòng làm mới mã trước khi lưu." });
    }
    const systemId = candidateSystemId || createUniqueSystemId(otherRecords);
    const recordId = existing || legacyExisting ? String(requestedRecordId) : systemId;
    const savedDisplayCode = getCanonicalCaseCode(normalizedData);
    const isNewRecord = !(existing || legacyExisting);
    let displayCode = isLitigationRecord
      ? (isNewRecord || savedDisplayCode === "—" ? "" : savedDisplayCode)
      : normalizedData.code || data?.code;
    let recordData = {
      ...normalizedData,
      id: recordId,
      systemId,
      ...(displayCode ? { code: displayCode, caseCode: displayCode } : {}),
      deleted: false,
      is_deleted: false,
      deletedAt: null,
      deleted_at: null,
      deletedBy: null,
      deleted_by: null,
      deleteReason: null,
      status: (data?.status === "TRASHED" ? "Đang xử lý" : data?.status) || "Đang xử lý"
    };
    
    if (req.body?.createOnly && (existing || legacyExisting)) {
      return res.status(409).json({ error: "Mã hồ sơ đã tồn tại. Hồ sơ mới không được ghi đè hồ sơ cũ." });
    }
    
    if (!existingRecord && !canEditAll && !canEditPersonal) {
      return res.status(403).json({ error: "Bạn không có quyền tạo mới hồ sơ" });
    }

    if (!existingRecord && !canEditAll && !isAssignedToUser(recordData, userName)) {
      return res.status(403).json({ error: "Bạn chỉ có thể tạo hồ sơ được giao cho chính mình." });
    }

    if (existingRecord && !canEditAll) {
      if (!canEditPersonal || !isAssignedToUser(existingRecord, userName)) {
        return res.status(403).json({ error: "Bạn không có quyền cập nhật hồ sơ này." });
      }
    }

    const hasSubmittedProgress = data && Object.prototype.hasOwnProperty.call(data, "progressSteps");
    const progressSteps = hasSubmittedProgress ? data.progressSteps : (existing as any)?.progressSteps;
    if (isCaseCompletionStatus(recordData.status) && !getCaseProgressSummary(progressSteps).isComplete) {
      return res.status(422).json({ error: "Không thể đóng hồ sơ khi checklist tiến độ chưa hoàn tất." });
    }

    if (isLitigationRecord) {
      const allocation = withLitigationCodeAllocation(
        db,
        () => displayCode || getNextLitigationCode(data?.category || data?.caseType),
        (code) => {
          displayCode = code;
          recordData = { ...recordData, code, caseCode: code };
          const normalizedCode = code.toLowerCase();
          const duplicateCode = SystemDataAccess.getAllRecords(["litigation"]).some((record: any) => {
            const sameRecord = [record.id, record.systemId]
              .some((key) => String(key || "") === String(recordId));
            return !sameRecord && getCanonicalCaseCode(record).toLowerCase() === normalizedCode;
          });
          if (duplicateCode) return false;

          if (!persistCaseCodeIfColumnExists(db, String(recordId), code)) {
            throw new Error("Không thể lưu mã hồ sơ: cột cases.code không khả dụng.");
          }
          SystemDataAccess.saveRecord(recordData);
          return true;
        }
      );
      if (!allocation.result) {
        return res.status(409).json({ error: "Mã hồ sơ đã được sử dụng. Vui lòng làm mới mã trước khi lưu." });
      }
    } else {
      SystemDataAccess.saveRecord(recordData);
    }

    // Dynamic real-time database synchronization with cases table
    try {
      let clientUserId = "";
      if (data.client) {
        const clientUser = db.prepare("SELECT id FROM users WHERE role = 'client' AND name = ?").get(data.client) as any;
        if (clientUser) {
          clientUserId = String(clientUser.id);
        } else {
          // Create client user dynamically if they do not exist
          const dummyPhone = "0" + Math.floor(100000000 + Math.random() * 900000000);
          try {
            const clientPasswordHash = bcrypt.hashSync(generateOneTimePassword(), 12);
            const result = db.prepare("INSERT INTO users (username, password, name, phone, role) VALUES (?, ?, ?, ?, 'client')").run(dummyPhone, clientPasswordHash, data.client, dummyPhone);
            clientUserId = String(result.lastInsertRowid);
          } catch (err) {
            const existingByPhone = db.prepare("SELECT id FROM users WHERE role = 'client' LIMIT 1").get() as any;
            clientUserId = existingByPhone ? String(existingByPhone.id) : "1";
          }
        }
      } else {
        clientUserId = "1";
      }

      const existingCase = db.prepare("SELECT id FROM cases WHERE id = ?").get(recordId) as any;
      const caseName = data.title || data.name || "Vụ việc chưa đặt tên";
      const caseFee = Number(data.revenue || data.feeAmount || 0);

      if (existingCase) {
        db.prepare("UPDATE cases SET name = ?, client = ?, fee = ?, is_deleted = 0, deleted_at = NULL, deleted_by = NULL, delete_reason = NULL WHERE id = ?").run(caseName, clientUserId, caseFee, recordId);
      } else {
        db.prepare("INSERT INTO cases (id, name, client, fee, is_deleted, deleted_at, deleted_by, delete_reason) VALUES (?, ?, ?, ?, 0, NULL, NULL, NULL)").run(recordId, caseName, clientUserId, caseFee);
      }
      const caseColumns = db.prepare("PRAGMA table_info(cases)").all() as Array<{ name: string }>;
      if (caseColumns.some((column) => column.name === "code")) {
        db.prepare("UPDATE cases SET code = ? WHERE id = ?").run(displayCode || null, recordId);
      }
      db.prepare("DELETE FROM recycle_bin WHERE id = ? OR master_id = ?").run(recordId, recordId);
      try {
        await deleteFromFirestore("recycle_bin", recordId);
      } catch (e) {}

      // Sync Payment & Payment Schedules in Payment Center
      try {
        const caseCode = displayCode || data.contractId || data.systemId || id;
        const clientName = data.client || "Khách hàng";
        const hostUrl = `${req.protocol}://${req.get("host")}`;
        paymentService.syncCasePayment(recordId, caseCode, clientName, caseFee, hostUrl);
      } catch (payErr) {
        console.error("Error syncing payment center:", payErr);
      }

      // Sync to finance transactions as Revenue (Doanh thu)
      try {
        const isDraft = data.isOcrDraft || (data.status && typeof data.status === "string" && (data.status.toLowerCase().includes("nháp") || data.status.toLowerCase().includes("draft")));
        if (!isDraft && caseFee > 0) {
          const existingTx = db.prepare("SELECT id FROM finance_transactions WHERE description LIKE ? OR description LIKE ? OR description LIKE ?").get(`Doanh thu từ hồ sơ ${recordId}:%`, `Ghi nhận doanh thu từ hồ sơ quét CCCD ${recordId}:%`, `%[mã hệ thống ${recordId}]%`) as any;
          if (existingTx) {
            db.prepare("UPDATE finance_transactions SET amount = ?, description = ? WHERE id = ?").run(caseFee, `Doanh thu từ hồ sơ ${displayCode || recordId} [mã hệ thống ${recordId}]: ${caseName}`, existingTx.id);
          } else {
            db.prepare(`
              INSERT INTO finance_transactions (type, amount, category, description, date, created_by, status)
              VALUES ('thu', ?, 'Phí dịch vụ', ?, ?, ?, 'completed')
            `).run(
              caseFee,
              `Doanh thu từ hồ sơ ${displayCode || recordId} [mã hệ thống ${recordId}]: ${caseName}`,
              data.date || new Date().toISOString().split("T")[0],
              userName || data.mainAssignee || "Hệ thống"
            );
          }
        }
      } catch (txErr) {
        console.error("Error syncing erp_record fee to finance_transactions:", txErr);
      }
    } catch (err) {
      console.error("Error syncing erp_records to cases:", err);
    }

    // Audit Logging: Record creation or modification
    try {
      const isNew = !existing;
      const actionName = isNew ? "CREATE_RECORD" : "UPDATE_RECORD";
      const nowIso = new Date().toISOString();
      const caseTitle = data.title || data.name || (data.contractDetails?.contractName) || `Hồ sơ ${recordId}`;
      const logDetails: any = {
        title: caseTitle,
        client: data.client || "",
        clientPhone: data.clientPhone || "",
        category: data.category || data.practice_area || "",
        status: data.status || "Đang xử lý",
        mainAssignee: data.mainAssignee || userName || "Quản trị viên",
        feeAmount: Number(data.revenue || data.feeAmount || 0),
        contractId: data.contractId || displayCode || data.systemId || recordId,
        isNewRecord: isNew
      };

      if (existing) {
        const changedFields: string[] = [];
        if (existing.title !== data.title && data.title) changedFields.push(`Tiêu đề: "${existing.title || ''}" -> "${data.title}"`);
        if (existing.status !== data.status && data.status) changedFields.push(`Trạng thái: "${existing.status || ''}" -> "${data.status}"`);
        if (existing.client !== data.client && data.client) changedFields.push(`Khách hàng: "${existing.client || ''}" -> "${data.client}"`);
        if (existing.mainAssignee !== data.mainAssignee && data.mainAssignee) changedFields.push(`Phụ trách: "${existing.mainAssignee || ''}" -> "${data.mainAssignee}"`);
        if (Number(existing.revenue || existing.feeAmount || 0) !== Number(data.revenue || data.feeAmount || 0)) {
          changedFields.push(`Phí vụ việc: ${existing.revenue || existing.feeAmount || 0} -> ${data.revenue || data.feeAmount || 0}`);
        }
        logDetails.changedFields = changedFields;
      }

      TrashService.logAudit({
        action: actionName,
        entityType: "erp_records",
        entityId: String(id),
        performedBy: userName || "Quản trị viên",
        performedAt: nowIso,
        reason: isNew ? "Tạo mới hồ sơ vụ việc trên hệ thống ERP" : "Cập nhật / chỉnh sửa thông tin hồ sơ ERP",
        result: "SUCCESS",
        details: logDetails
      });
    } catch (auditErr) {
      console.error("Error logging record audit:", auditErr);
    }

    // Emit real-time synchronization event to all connected clients
    try {
      const io = req.app.get("io");
      if (io) {
        io.to("authenticated_users").emit("erp_record_updated");
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    // Cloud persistence must not delay the local transaction or Socket.IO update.
    // The Firestore service owns quota fallback and will no-op when cloud sync is blocked.
    void (async () => {
      try {
        await syncRowToFirestore("erp_records", recordId);
        await syncRowToFirestore("cases", recordId);
        const domain = mapCategoryToDomain(data.category || data.practice_area);
        await syncRowToFirestore(`${domain}_cases`, recordId);
      } catch (fsErr) {
        console.warn("Deferred Firestore sync skipped:", fsErr);
      }
    })();

    res.json({success: true});
  } catch(e) {
    res.status(500).json({error: "Server error"});
  }
});

router.delete("/erp-records/:id", requireInternalAccountAccess, async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Người dùng";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const canDelete = !!p?.deleteRecords;

    if (!canDelete) {
      return res.status(403).json({ 
        success: false, 
        message: "LỖI PHÂN QUYỀN (403): Tài khoản của bạn không có đặc quyền xóa dữ liệu pháp lý.",
        error: "Bạn không có quyền xóa hồ sơ này (yêu cầu quyền deleteRecords)" 
      });
    }

    const { id } = req.params;
    const reason = req.body?.reason || req.query?.reason || "Người dùng thực hiện xóa hồ sơ";
    const fallbackData = req.body?.data;

    const trashedData = await TrashService.softDelete(id, userName, reason, fallbackData);

    // Emit real-time deletion event to all connected clients
    try {
      const io = req.app.get("io");
      if (io) {
        io.to("authenticated_users").emit("erp_record_deleted");
        io.to("erp_users").emit("recycle_bin_updated", { action: "add", id });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ 
      success: true, 
      message: "Hồ sơ đã được di chuyển vào thùng rác lưu trữ 30 ngày thành công.",
      data: trashedData 
    });
  } catch(e: any) {
    const isValidation = e.message && (e.message.includes("KHÔNG THỂ XÓA") || e.message.includes("CHẶN THAO TÁC") || e.message.includes("LỖI PHÂN QUYỀN"));
    res.status(isValidation ? 400 : 500).json({ 
      success: false, 
      message: e.message || "Lỗi xử lý cơ sở dữ liệu hệ thống",
      error: e.message || "Server error" 
    });
  }
});

const deleteCaseHandler = async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Người dùng";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const canDelete = !!p?.deleteRecords;

    if (!canDelete) {
      return res.status(403).json({ 
        success: false, 
        message: "LỖI PHÂN QUYỀN (403): Tài khoản của bạn không có đặc quyền xóa dữ liệu pháp lý.",
        error: "Bạn không có quyền xóa hồ sơ này (yêu cầu quyền deleteRecords)" 
      });
    }

    const { id } = req.params;
    const reason = req.body?.reason || req.query?.reason || "Xóa vụ việc";

    const trashedData = await TrashService.softDelete(id, userName, reason, req.body?.data);

    try {
      const io = req.app.get("io");
      if (io) {
        io.to("authenticated_users").emit("erp_record_deleted");
        io.to("erp_users").emit("recycle_bin_updated", { action: "add", id });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ 
      success: true, 
      message: "Hồ sơ đã được di chuyển vào thùng rác lưu trữ 30 ngày thành công.",
      data: trashedData 
    });
  } catch (err: any) {
    const isValidation = err.message && (err.message.includes("KHÔNG THỂ XÓA") || err.message.includes("CHẶN THAO TÁC") || err.message.includes("LỖI PHÂN QUYỀN"));
    res.status(isValidation ? 400 : 500).json({ 
      success: false, 
      message: err.message || "Lỗi xử lý cơ sở dữ liệu hệ thống",
      error: err.message || "Server error" 
    });
  }
};

router.delete("/cases/:id", auth, requirePermission("deleteRecords"), deleteCaseHandler);
router.delete("/case/:id", auth, requirePermission("deleteRecords"), deleteCaseHandler);

// --- RECYCLE BIN & RESTORE ENDPOINTS ---
const getTrashHandler = async (req: any, res: any) => {
  try {
    // Ensure all soft-deleted records across tables are synchronized and 30-day purge is run
    await TrashService.syncAndBackfillTrash();

    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const offset = Math.max(0, parseInt(req.query.cursor as string) || 0);
    const searchQuery = (req.query.q || req.query.search || "") as string;

    const allItems = await TrashService.listTrash(searchQuery);
    const returnedItems = allItems.slice(offset, offset + limit);
    const nextOffset = offset + returnedItems.length;

    res.json({
      success: true,
      data: returnedItems,
      items: returnedItems,
      count: returnedItems.length,
      totalCount: allItems.length,
      pagination: {
        limit,
        nextCursor: nextOffset < allItems.length ? String(nextOffset) : null,
        hasNextPage: nextOffset < allItems.length
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message, success: false });
  }
};

router.get("/recycle-bin", auth, requirePermission("deleteRecords"), getTrashHandler);
router.get("/trash", auth, requirePermission("deleteRecords"), getTrashHandler);
router.get("/trash/records", auth, requirePermission("deleteRecords"), getTrashHandler);
router.get("/trash/items", auth, requirePermission("deleteRecords"), getTrashHandler);

router.post("/trash/restore", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Người dùng";
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : Array.isArray(req.body?.caseIds) ? req.body.caseIds : [];

    if (!ids.length) {
      return res.status(400).json({ success: false, error: "Danh sách ID cần khôi phục không hợp lệ." });
    }

    const results: any[] = [];
    for (const id of ids) {
      const restoredData = await TrashService.restore(String(id), userName);
      results.push(restoredData);

      try {
        const io = req.app.get("io");
        if (io) {
          io.to("authenticated_users").emit("erp_record_restored");
          io.to("erp_users").emit("recycle_bin_updated", { action: "restore", id: String(id) });
        }
      } catch (ioErr) {}
    }

    try {
      req.app.get("io")?.to("authenticated_users").emit("finance_updated");
    } catch (ioErr) {}

    res.json({ success: true, data: results, message: `Khôi phục ${ids.length} mục từ thùng rác thành công.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "Không thể khôi phục mục từ thùng rác." });
  }
});

router.delete("/trash/hard-delete", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const allowed = !!p?.deleteRecords;

    if (!allowed) {
      return res.status(403).json({ success: false, error: "Chỉ Quản trị viên, Ban Giám đốc hoặc Kiểm soát viên mới có quyền xóa vĩnh viễn dữ liệu." });
    }

    const ids = Array.isArray(req.body?.ids) ? req.body.ids : Array.isArray(req.body?.caseIds) ? req.body.caseIds : [];
    if (!ids.length) {
      return res.status(400).json({ success: false, error: "Danh sách ID cần xóa vĩnh viễn không hợp lệ." });
    }

    const failedIds: string[] = [];
    for (const id of ids) {
      const deleted = await TrashService.permanentDelete(String(id), userName);
      if (!deleted) failedIds.push(String(id));
    }

    if (failedIds.length > 0) {
      return res.status(409).json({
        success: false,
        error: `Không thể xác nhận xóa vĩnh viễn ${failedIds.length} mục trong thùng rác.`,
        failedIds
      });
    }

    res.json({ success: true, message: `Đã xóa vĩnh viễn thành công ${ids.length} mục.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "Không thể xóa vĩnh viễn mục trong thùng rác." });
  }
});

router.delete("/trash/empty", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const allowed = !!p?.deleteRecords;

    if (!allowed) {
      return res.status(403).json({ success: false, error: "Bạn không có quyền dọn sạch thùng rác hệ thống." });
    }

    const count = await TrashService.emptyTrash(userName);
    res.json({ success: true, count, message: `Đã dọn sạch thùng rác. Tổng số mục đã xóa hoàn toàn: ${count}` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || "Không thể dọn sạch thùng rác." });
  }
});

const restoreCaseHandler = async (req: any, res: any) => {
  try {
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Người dùng";
    const { id } = req.params;

    const restoredData = await TrashService.restore(id, userName);

    // Emit real-time restore event
    try {
      const io = req.app.get("io");
      if (io) {
        io.to("authenticated_users").emit("erp_record_restored");
        io.to("erp_users").emit("recycle_bin_updated", { action: "restore", id });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ success: true, data: restoredData, message: "Khôi phục hồ sơ thành công" });
  } catch (err: any) {
    res.status(500).json({ error: err.message, success: false });
  }
};

router.post("/recycle-bin/:id/restore", auth, requirePermission("deleteRecords"), restoreCaseHandler);
router.post("/trash/:id/restore", auth, requirePermission("deleteRecords"), restoreCaseHandler);
router.post("/erp-records/:id/restore", auth, requirePermission("deleteRecords"), restoreCaseHandler);

const permanentDeleteCaseHandler = async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const allowed = !!p?.deleteRecords;

    if (!allowed) {
      return res.status(403).json({ error: "Chỉ Quản trị viên, Ban Giám đốc hoặc Kiểm soát viên mới có quyền xóa vĩnh viễn dữ liệu." });
    }

    const { id } = req.params;
    if (id === "all" || id === "empty") {
      await TrashService.emptyTrash(userName);
    } else {
      await TrashService.permanentDelete(id, userName);
    }

    try {
      const io = req.app.get("io");
      if (io) {
        io.to("authenticated_users").emit("erp_record_permanently_deleted");
        io.to("erp_users").emit("recycle_bin_updated", { action: "permanent_delete", id });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ success: true, message: "Đã xóa vĩnh viễn hồ sơ khỏi hệ thống" });
  } catch (err: any) {
    res.status(500).json({ error: err.message, success: false });
  }
};

router.delete("/trash/delete-permanent", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "Danh sách ID không hợp lệ hoặc rỗng!" });
    }

    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";

    for (const id of ids) {
      await TrashService.permanentDelete(id, userName);
    }

    try {
      const io = req.app.get("io");
      if (io) {
        io.to("erp_users").emit("recycle_bin_updated", { action: "bulk_permanent_delete", ids });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ success: true, message: `Đã xóa vĩnh viễn thành công ${ids.length} mục ra khỏi hệ thống.` });
  } catch (err: any) {
    console.error("Lỗi khi xóa vĩnh viễn:", err);
    res.status(500).json({ error: err.message || "Lỗi hệ thống khi thực thi xóa vĩnh viễn.", success: false });
  }
});

router.delete("/trash/empty-bin", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const mappedRole = mapRoleToDb(userRole);
    const permissions = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const allowed = !!permissions?.deleteRecords;
    if (!allowed) {
      return res.status(403).json({ success: false, error: "Chỉ Quản trị viên, Ban Giám đốc hoặc Kiểm soát viên mới có quyền dọn sạch thùng rác." });
    }

    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
    const count = await TrashService.emptyTrash(userName);

    try {
      const io = req.app.get("io");
      if (io) {
        io.to("erp_users").emit("recycle_bin_updated", { action: "empty_all" });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ success: true, message: `Đã dọn sạch thùng rác. Tổng số mục đã xóa hoàn toàn: ${count}` });
  } catch (err: any) {
    console.error("Lỗi khi dọn rác:", err);
    res.status(500).json({ error: err.message || "Không thể dọn sạch thùng rác.", success: false });
  }
});

router.delete("/recycle-bin/:id", auth, requirePermission("deleteRecords"), permanentDeleteCaseHandler);
router.delete("/trash/:id", auth, requirePermission("deleteRecords"), permanentDeleteCaseHandler);

router.delete("/recycle-bin", auth, requirePermission("deleteRecords"), async (req: any, res: any) => {
  try {
    const userRole = req.user?.role || req.session?.user?.role;
    const userName = req.user?.name || req.user?.username || req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
    const mappedRole = mapRoleToDb(userRole);
    const p = db.prepare(`SELECT deleteRecords FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const allowed = !!p?.deleteRecords;

    if (!allowed) {
      return res.status(403).json({ error: "Chỉ Quản trị viên, Ban Giám đốc hoặc Kiểm soát viên mới có quyền xóa vĩnh viễn dữ liệu." });
    }

    const count = await TrashService.emptyTrash(userName);

    try {
      const io = req.app.get("io");
      if (io) {
        io.to("erp_users").emit("recycle_bin_updated", { action: "empty_all" });
        io.to("authenticated_users").emit("finance_updated");
      }
    } catch (ioErr) {}

    res.json({ success: true, count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/audit-logs", requireAuditLogAccess, (req: any, res: any) => {
  try {
    const logs = db.prepare("SELECT * FROM audit_logs ORDER BY rowid DESC LIMIT 200").all();
    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/activity-logs", requireAuditLogAccess, (req: any, res: any) => {
  try {
    const { action, search, from, to, limit = 300 } = req.query;
    let query = "SELECT * FROM audit_logs";
    const conditions: string[] = [];
    const params: any[] = [];

    if (action && action !== "all") {
      const actStr = String(action).toLowerCase();
      if (actStr === "create") {
        conditions.push("(action LIKE '%CREATE%' OR action LIKE '%Tạo%')");
      } else if (actStr === "update") {
        conditions.push("(action LIKE '%UPDATE%' OR action LIKE '%Cập nhật%' OR action LIKE '%Sửa%')");
      } else if (actStr === "delete") {
        conditions.push("(action LIKE '%DELETE%' OR action LIKE '%Xóa%')");
      } else if (actStr === "restore") {
        conditions.push("(action LIKE '%RESTORE%' OR action LIKE '%Khôi phục%')");
      } else {
        conditions.push("action = ?");
        params.push(action);
      }
    }

    if (search && typeof search === "string" && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push("(user LIKE ? OR action LIKE ? OR entityId LIKE ? OR performedBy LIKE ? OR reason LIKE ? OR details LIKE ?)");
      params.push(term, term, term, term, term, term);
    }

    if (from) {
      conditions.push("(performedAt >= ? OR time >= ?)");
      params.push(String(from), String(from));
    }
    if (to) {
      conditions.push("(performedAt <= ? OR time <= ?)");
      params.push(String(to), String(to));
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    query += " ORDER BY rowid DESC LIMIT ?";
    params.push(Math.min(Number(limit) || 300, 1000));

    const rows = db.prepare(query).all(...params) as any[];

    // Fetch user map for role badges
    let userRoleMap: Record<string, string> = {};
    try {
      const userRows = db.prepare("SELECT username, name, role FROM users").all() as any[];
      userRows.forEach((u: any) => {
        if (u.name) userRoleMap[u.name.toLowerCase()] = u.role;
        if (u.username) userRoleMap[u.username.toLowerCase()] = u.role;
      });
    } catch (e) {}

    const formattedLogs = rows.map((r: any) => {
      let parsedDetails: any = {};
      if (r.details) {
        try {
          parsedDetails = typeof r.details === "string" ? JSON.parse(r.details) : r.details;
        } catch (e) {
          parsedDetails = { raw: r.details };
        }
      }

      const userName = r.user || r.performedBy || "Quản trị viên";
      const userRole = userRoleMap[userName.toLowerCase()] ||
        (userName.toLowerCase().includes("admin") || userName.toLowerCase().includes("giám đốc") ? "admin" : "staff");

      return {
        id: r.id,
        user: userName,
        performedBy: r.performedBy || userName,
        role: userRole,
        action: r.action,
        entityType: r.entityType || "erp_records",
        entityId: r.entityId || parsedDetails?.id || parsedDetails?.contractId || "",
        performedAt: r.performedAt || r.time || new Date().toISOString(),
        time: r.time || r.performedAt || new Date().toISOString(),
        reason: r.reason || "",
        result: r.result || "SUCCESS",
        details: parsedDetails
      };
    });

    // Compute summary metrics for compliance overview
    const totalCount = db.prepare("SELECT COUNT(*) as count FROM audit_logs").get() as any;
    const createCount = db.prepare("SELECT COUNT(*) as count FROM audit_logs WHERE action LIKE '%CREATE%'").get() as any;
    const updateCount = db.prepare("SELECT COUNT(*) as count FROM audit_logs WHERE action LIKE '%UPDATE%'").get() as any;
    const deleteCount = db.prepare("SELECT COUNT(*) as count FROM audit_logs WHERE action LIKE '%DELETE%'").get() as any;
    const restoreCount = db.prepare("SELECT COUNT(*) as count FROM audit_logs WHERE action LIKE '%RESTORE%'").get() as any;

    res.json({
      success: true,
      data: formattedLogs,
      metrics: {
        total: totalCount?.count || formattedLogs.length,
        creations: createCount?.count || 0,
        modifications: updateCount?.count || 0,
        deletions: deleteCount?.count || 0,
        restorations: restoreCount?.count || 0
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- REAL-TIME EVENTS ENDPOINTS ---
router.get("/events", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    if (getAccountType(user) !== "INTERNAL") {
      return res.status(403).json({ error: "Chỉ tài khoản nội bộ được xem lịch làm việc." });
    }
    const userId = Number(user?.id);
    const rows = db.prepare(`
      SELECT e.*,
        r.report AS workReport,
        r.submitted_at AS workReportSubmittedAt,
        r.schedule_start_at AS workReportScheduleStartAt,
        q.status AS reportUnlockStatus,
        q.reason AS reportUnlockReason,
        q.schedule_start_at AS reportUnlockScheduleStartAt
      FROM system_events e
      LEFT JOIN event_work_reports r ON r.id = (
        SELECT report.id FROM event_work_reports report
        WHERE report.event_id = e.id AND report.user_id = ?
        ORDER BY report.submitted_at DESC LIMIT 1
      )
      LEFT JOIN event_report_unlock_requests q ON q.id = (
        SELECT request.id FROM event_report_unlock_requests request
        WHERE request.event_id = e.id AND request.user_id = ?
        ORDER BY request.id DESC LIMIT 1
      )
      ORDER BY e.id DESC
    `).all(userId, userId);
    const formatted = rows.map((r: any) => ({
      ...r,
      allDay: Boolean(r.allDay),
      participants: (() => { try { return JSON.parse(r.participants || "[]"); } catch { return []; } })(),
      workReportAvailableAt: getEventWorkReportAvailableAt(r),
      workReportDueAt: getEventWorkReportDueAt(r),
      workReport: r.workReportScheduleStartAt === getEventWorkReportAvailableAt(r) ? r.workReport : null,
      workReportSubmittedAt: r.workReportScheduleStartAt === getEventWorkReportAvailableAt(r) ? r.workReportSubmittedAt : null,
      reportUnlockStatus: r.reportUnlockScheduleStartAt === getEventWorkReportAvailableAt(r) ? r.reportUnlockStatus : null,
      reportUnlockReason: r.reportUnlockScheduleStartAt === getEventWorkReportAvailableAt(r) ? r.reportUnlockReason : null,
      canReport: isEventReportParticipant(user, r),
    }));
    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function isEventReportParticipant(user: any, event: any): boolean {
  const userId = Number(user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0 || getAccountType(user) !== "INTERNAL") return false;
  if (String(event.created_by_id || "") === String(userId)) return true;
  const userNames = [user?.name, user?.username].map((name) => String(name || "").trim().toLowerCase()).filter(Boolean);
  const participants = Array.isArray(event.participants)
    ? event.participants
    : (() => {
      try {
        return JSON.parse(String(event.participants || "[]"));
      } catch {
        return [];
      }
    })();
  const isLegacyCreator = !String(event.created_by_id || "")
    && userNames.includes(String(event.created_by || "").trim().toLowerCase());
  return isLegacyCreator || (Array.isArray(participants) && participants.some((name: unknown) =>
    userNames.includes(String(name || "").trim().toLowerCase())
  ));
}

function getEventForWorkReport(eventId: string, user: any) {
  const event = db.prepare("SELECT * FROM system_events WHERE id = ?").get(eventId) as Record<string, unknown> | undefined;
  if (!event) return { event: null, status: 404 };
  if (!isEventReportParticipant(user, event)) return { event: null, status: 403 };
  return { event, status: 200 };
}

router.post("/events/:id/work-report", auth, (req: any, res: any) => {
  const user = req.user || req.session?.user;
  const report = typeof req.body?.report === "string" ? req.body.report.trim() : "";
  if (!report || report.length > 10_000) {
    return res.status(422).json({ error: "Báo cáo kết quả phải có nội dung và không quá 10.000 ký tự." });
  }
  const eventId = String(req.params.id || "");
  const access = getEventForWorkReport(eventId, user);
  if (!access.event) return res.status(access.status).json({ error: access.status === 404 ? "Không tìm thấy lịch làm việc." : "Bạn không được phân công trong lịch này." });
  const dueAt = getEventWorkReportDueAt(access.event);
  if (!dueAt) return res.status(422).json({ error: "Lịch làm việc không có ngày hoặc giờ hợp lệ để xác định hạn báo cáo." });
  const availableAt = getEventWorkReportAvailableAt(access.event);
  if (!availableAt || new Date() < new Date(availableAt)) {
    return res.status(409).json({ error: "Chưa đến giờ lịch làm việc; chưa thể gửi kết quả.", availableAt });
  }

  const userId = Number(user.id);
  const approvedRequest = db.prepare(`
    SELECT id FROM event_report_unlock_requests
    WHERE event_id = ? AND user_id = ? AND schedule_start_at = ? AND status = 'approved'
    ORDER BY id DESC LIMIT 1
  `).get(eventId, userId, availableAt) as { id: number } | undefined;
  if (isEventWorkReportLate(dueAt) && !approvedRequest) {
    return res.status(423).json({
      code: "REPORT_DEADLINE_PASSED",
      error: "Đã quá hạn báo cáo. Vui lòng gửi giải trình và chờ kiểm soát viên hoặc kiểm soát chất lượng phê duyệt.",
      dueAt,
    });
  }

  try {
    const submittedAt = new Date().toISOString();
    db.transaction(() => {
      db.prepare(`
        INSERT INTO event_work_reports (id, event_id, user_id, schedule_start_at, report, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_id, user_id, schedule_start_at) DO UPDATE SET report = excluded.report, submitted_at = excluded.submitted_at
      `).run(`${eventId}:${userId}:${availableAt}`, eventId, userId, availableAt, report, submittedAt);
      if (approvedRequest) {
        db.prepare("UPDATE event_report_unlock_requests SET status = 'used' WHERE id = ?").run(approvedRequest.id);
      }
    })();
    req.app.get("io")?.emit("events_updated", { action: "work_report_updated", id: eventId });
    return res.json({ success: true, report, submittedAt, dueAt, unlockUsed: Boolean(approvedRequest) });
  } catch (error) {
    console.error("Unable to save scheduled work report:", error);
    return res.status(500).json({ error: "Không thể lưu báo cáo kết quả làm việc." });
  }
});

router.post("/events/:id/work-report-unlock-requests", auth, (req: any, res: any) => {
  const user = req.user || req.session?.user;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (reason.length < 10 || reason.length > 4000) {
    return res.status(422).json({ error: "Lý do giải trình phải từ 10 đến 4.000 ký tự." });
  }
  const eventId = String(req.params.id || "");
  const access = getEventForWorkReport(eventId, user);
  if (!access.event) return res.status(access.status).json({ error: access.status === 404 ? "Không tìm thấy lịch làm việc." : "Bạn không được phân công trong lịch này." });
  const dueAt = getEventWorkReportDueAt(access.event);
  if (!dueAt) return res.status(422).json({ error: "Lịch làm việc không có ngày hoặc giờ hợp lệ để xác định hạn báo cáo." });
  const availableAt = getEventWorkReportAvailableAt(access.event);
  if (!availableAt) return res.status(422).json({ error: "Không thể xác định thời điểm của lịch làm việc." });
  if (!isEventWorkReportLate(dueAt)) {
    return res.status(409).json({ error: "Chưa quá hạn báo cáo; bạn có thể cập nhật kết quả trực tiếp.", dueAt });
  }

  const userId = Number(user.id);
  const existing = db.prepare(`
    SELECT id, status FROM event_report_unlock_requests
    WHERE event_id = ? AND user_id = ? AND schedule_start_at = ? AND status IN ('pending', 'approved')
    ORDER BY id DESC LIMIT 1
  `).get(eventId, userId, availableAt) as { id: number; status: string } | undefined;
  if (existing) {
    return res.status(409).json({ error: "Đã có yêu cầu giải trình đang chờ hoặc được duyệt cho lịch này.", request: existing });
  }
  try {
    const result = db.prepare(`
      INSERT INTO event_report_unlock_requests (event_id, user_id, schedule_start_at, reason, requested_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(eventId, userId, availableAt, reason, new Date().toISOString());
    req.app.get("io")?.emit("event_report_unlock_requests_updated");
    req.app.get("io")?.emit("events_updated", { action: "work_report_unlock_requested", id: eventId });
    return res.json({ success: true, id: result.lastInsertRowid });
  } catch (error) {
    console.error("Unable to create scheduled report unlock request:", error);
    return res.status(500).json({ error: "Không thể gửi yêu cầu giải trình." });
  }
});

function canReviewEventReports(user: any): boolean {
  return getAccountType(user) === "INTERNAL"
    && ["admin", "director", "deputyDirector", "controller", "prosecutor"].includes(mapRoleToDb(user?.role));
}

router.get("/event-report-unlock-requests", auth, (req: any, res: any) => {
  const user = req.user || req.session?.user;
  if (!canReviewEventReports(user)) return res.status(403).json({ error: "Chỉ kiểm soát viên hoặc kiểm soát chất lượng được xem yêu cầu." });
  try {
    const rows = db.prepare(`
      SELECT request.id, request.event_id AS eventId, request.user_id AS userId,
        request.reason, request.status, request.requested_at AS requestedAt,
      request.schedule_start_at AS scheduleStartAt,
      event.title AS eventTitle, event.startDate, event.startTime, event.allDay, event.case_id AS caseId,
        COALESCE(staff.name, staff.username) AS staffName,
        request.review_feedback AS reviewFeedback
      FROM event_report_unlock_requests request
      JOIN system_events event ON event.id = request.event_id
      JOIN users staff ON staff.id = request.user_id
      WHERE request.status = 'pending'
      ORDER BY request.requested_at
    `).all();
    return res.json(rows
      .filter((row: any) => row.scheduleStartAt === getEventWorkReportAvailableAt(row))
      .map((row: any) => ({ ...row, dueAt: getEventWorkReportDueAt(row) })));
  } catch (error) {
    console.error("Unable to list scheduled report unlock requests:", error);
    return res.status(500).json({ error: "Không thể tải yêu cầu giải trình." });
  }
});

router.post("/event-report-unlock-requests/:id/decision", auth, (req: any, res: any) => {
  const user = req.user || req.session?.user;
  if (!canReviewEventReports(user)) return res.status(403).json({ error: "Chỉ kiểm soát viên hoặc kiểm soát chất lượng được duyệt yêu cầu." });
  const decision = req.body?.decision === "approved" || req.body?.decision === "rejected" ? req.body.decision : "";
  if (!decision) return res.status(422).json({ error: "Quyết định phải là approved hoặc rejected." });
  const requestId = Number(req.params.id);
  if (!Number.isSafeInteger(requestId) || requestId <= 0) return res.status(422).json({ error: "Mã yêu cầu không hợp lệ." });

  try {
    const request = db.prepare(`
      SELECT request.event_id AS eventId, request.schedule_start_at AS scheduleStartAt,
        event.startDate, event.startTime, event.allDay, event.date
      FROM event_report_unlock_requests request
      JOIN system_events event ON event.id = request.event_id
      WHERE request.id = ? AND request.status = 'pending'
    `).get(requestId) as {
      eventId: string;
      scheduleStartAt: string;
      startDate: string;
      startTime: string;
      allDay: number;
      date: string;
    } | undefined;
    if (!request) return res.status(409).json({ error: "Yêu cầu không còn chờ phê duyệt." });
    if (request.scheduleStartAt !== getEventWorkReportAvailableAt(request)) {
      db.prepare("UPDATE event_report_unlock_requests SET status = 'superseded' WHERE id = ?").run(requestId);
      return res.status(409).json({ error: "Lịch làm việc đã thay đổi; cần gửi lại giải trình cho lịch mới." });
    }
    const reviewerName = String(user?.name || user?.username || "Kiểm soát");
    const result = db.prepare(`
      UPDATE event_report_unlock_requests
      SET status = ?, reviewed_by_id = ?, reviewed_by_name = ?, reviewed_at = ?, review_feedback = ?
      WHERE id = ? AND status = 'pending'
    `).run(
      decision,
      Number(user.id),
      reviewerName,
      new Date().toISOString(),
      typeof req.body?.feedback === "string" ? req.body.feedback.trim().slice(0, 4000) : "",
      requestId,
    );
    if (result.changes === 0) return res.status(409).json({ error: "Yêu cầu không còn chờ phê duyệt." });
    req.app.get("io")?.emit("event_report_unlock_requests_updated");
    req.app.get("io")?.emit("events_updated", { action: "work_report_unlock_decided" });
    return res.json({ success: true, id: requestId, status: decision });
  } catch (error) {
    console.error("Unable to decide scheduled report unlock request:", error);
    return res.status(500).json({ error: "Không thể cập nhật quyết định giải trình." });
  }
});

router.post("/events", requirePermission("manageEvents"), (req: any, res: any) => {
  try {
    const event = req.body;
    const id = String(event.id || Date.now() + Math.random());
    const previousEvent = db.prepare("SELECT * FROM system_events WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    const nextScheduleStartAt = getEventWorkReportAvailableAt(event);
    if (!nextScheduleStartAt || !getEventWorkReportDueAt(event)) {
      return res.status(422).json({ success: false, error: "Lịch làm việc cần có ngày và giờ hợp lệ để xác định hạn báo cáo." });
    }
    const scheduleChanged = Boolean(
      previousEvent && getEventWorkReportAvailableAt(previousEvent) !== nextScheduleStartAt,
    );
    const caseLink = resolveEventCaseLink(SystemDataAccess.getAllRecords(), event);
    if (caseLink.status === "ambiguous") {
      return res.status(409).json({ success: false, error: "Mã hồ sơ trùng khớp nhiều vụ việc; vui lòng chọn lại hồ sơ." });
    }
    if (caseLink.status === "invalid" || caseLink.status === "mismatch") {
      return res.status(400).json({ success: false, error: "Liên kết hồ sơ không hợp lệ hoặc mã hồ sơ không khớp." });
    }
    const user = req.user || req.session?.user;
    const userName = user?.name || user?.username || "Hệ thống";
    const participants = Array.isArray(event.participants)
      ? event.participants.map((participant: unknown) => String(participant).trim()).filter(Boolean).slice(0, 100)
      : [];

    db.transaction(() => {
      db.prepare(`
      INSERT INTO system_events (id, title, date, startDate, start, startTime, end, endTime, type, location, priority, allDay, reminder, notes, color, icon, created_by, created_by_id, participants, case_id, case_code, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title, date=excluded.date, startDate=excluded.startDate, start=excluded.start, startTime=excluded.startTime,
        end=excluded.end, endTime=excluded.endTime, type=excluded.type, location=excluded.location, priority=excluded.priority,
        allDay=excluded.allDay, reminder=excluded.reminder, notes=excluded.notes, color=excluded.color, icon=excluded.icon,
        created_by=excluded.created_by, created_by_id=COALESCE(system_events.created_by_id, excluded.created_by_id),
        participants=excluded.participants, case_id=excluded.case_id, case_code=excluded.case_code, updated_at=excluded.updated_at
      `).run(
      id,
      event.title || "Sự kiện",
      event.date || new Date().toISOString().split("T")[0],
      event.startDate || event.date || new Date().toISOString().split("T")[0],
      event.start || event.startTime || "09:00",
      event.startTime || event.start || "09:00",
      event.end || event.endTime || "10:00",
      event.endTime || event.end || "10:00",
      event.type || "Khác",
      event.location || "Văn phòng Luật",
      event.priority || "Bình thường",
      event.allDay ? 1 : 0,
      event.reminder || "15_min",
      event.notes || "",
      event.color || "emerald",
      event.icon || "Briefcase",
      userName,
      String(user?.id || ""),
      JSON.stringify(participants),
      caseLink.status === "linked" && caseLink.caseId ? caseLink.caseId : null,
      caseLink.status === "linked" && caseLink.caseCode ? caseLink.caseCode : null,
      new Date().toISOString()
      );
      if (scheduleChanged) {
        db.prepare(`
          UPDATE event_report_unlock_requests SET status = 'superseded'
          WHERE event_id = ? AND status IN ('pending', 'approved')
        `).run(id);
      }
    })();

    const io = req.app.get("io");
    if (io) io.emit("events_updated", { action: "upsert", id });

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/events/:id", requirePermission("manageEvents"), (req: any, res: any) => {
  try {
    const { id } = req.params;
    db.prepare("DELETE FROM system_events WHERE id = ?").run(id);

    const io = req.app.get("io");
    if (io) io.emit("events_updated", { action: "delete", id });

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- REAL-TIME NOTIFICATIONS ENDPOINTS ---
router.get("/notifications", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const rows = db.prepare(`
      SELECT n.*, state.read_at AS user_read_at, state.dismissed_at AS user_dismissed_at
      FROM system_notifications n
      LEFT JOIN system_notification_user_state state
        ON state.item_type = 'notification' AND state.item_id = n.id AND state.user_id = ?
      ORDER BY n.created_at DESC LIMIT 100
    `).all(String(user?.id || "")) as any[];
    const formatted = rows.filter((row) => !row.user_dismissed_at && canViewNotification(user, row)).map((r: any) => ({
      ...r,
      read: Boolean(r.user_read_at || r.read),
      selectedUsers: r.selectedUsers ? JSON.parse(r.selectedUsers) : [],
      selectedCases: r.selectedCases ? JSON.parse(r.selectedCases) : []
    }));
    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/notifications", requirePermission("manageEvents"), (req: any, res: any) => {
  try {
    const notif = req.body;
    const user = req.user || req.session?.user;
    const id = String(notif.id || Date.now() + Math.random());
    const createdAt = new Date().toISOString();
    const sendTo = String(notif.sendTo || "all");
    const selectedUsers = Array.isArray(notif.selectedUsers)
      ? notif.selectedUsers.filter((username: unknown): username is string => typeof username === "string")
      : [];
    if (sendTo === "specific" && selectedUsers.length === 0) {
      return res.status(400).json({ success: false, error: "Vui lòng chọn ít nhất một người nhận." });
    }
    if (sendTo !== "all" && sendTo !== "specific" && !db.prepare("SELECT 1 FROM role_permissions WHERE role = ?").get(mapRoleToDb(sendTo))) {
      return res.status(400).json({ success: false, error: "Nhóm người nhận không hợp lệ." });
    }

    db.prepare(`
      INSERT INTO system_notifications (id, title, content, time, read, importance, sendTo, selectedUsers, selectedCases, sender, displaySendTo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title, content=excluded.content, time=excluded.time, read=excluded.read, importance=excluded.importance,
        sendTo=excluded.sendTo, selectedUsers=excluded.selectedUsers, selectedCases=excluded.selectedCases, sender=excluded.sender,
        displaySendTo=excluded.displaySendTo
    `).run(
      id,
      notif.title || "Thông báo",
      notif.content || "",
      notif.time || new Date().toLocaleTimeString("vi-VN"),
      0,
      notif.importance || "normal",
      notif.sendTo || "all",
      JSON.stringify(notif.selectedUsers || []),
      JSON.stringify(notif.selectedCases || []),
      user?.name || user?.username || "Hệ thống",
      notif.displaySendTo || "Tất cả",
      createdAt
    );

    const io = req.app.get("io");
    if (io) io.to("authenticated_users").emit("notifications_updated", { action: "upsert", id });

    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const markNotificationsReadForUser = (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const rows = db.prepare("SELECT * FROM system_notifications").all() as any[];
    const visibleIds = rows.filter((row) => canViewNotification(user, row)).map((row) => String(row.id));
    const markRead = db.prepare(`
      INSERT INTO system_notification_user_state (item_type, item_id, user_id, read_at, dismissed_at)
      VALUES ('notification', ?, ?, ?, NULL)
      ON CONFLICT(item_type, item_id, user_id) DO UPDATE SET read_at = excluded.read_at
    `);
    const markAllRead = db.transaction(() => {
      const readAt = new Date().toISOString();
      for (const id of visibleIds) markRead.run(id, String(user.id), readAt);
    });
    markAllRead();
    const io = req.app.get("io");
    if (io) io.to("authenticated_users").emit("notifications_updated", { action: "read_all", userId: String(user.id) });
    res.json({ success: true, ids: visibleIds });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

router.put("/notifications/:id/read", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const notification = db.prepare("SELECT * FROM system_notifications WHERE id = ?").get(req.params.id) as any;
    if (!notification) return res.status(404).json({ error: "Notification not found" });
    if (!canViewNotification(user, notification)) return res.status(403).json({ error: "Access denied" });
    db.prepare(`
      INSERT INTO system_notification_user_state (item_type, item_id, user_id, read_at, dismissed_at)
      VALUES ('notification', ?, ?, ?, NULL)
      ON CONFLICT(item_type, item_id, user_id) DO UPDATE SET read_at = excluded.read_at
    `).run(String(notification.id), String(user.id), new Date().toISOString());
    res.json({ success: true, id: String(notification.id) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/notifications/:id", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const notification = db.prepare("SELECT * FROM system_notifications WHERE id = ?").get(req.params.id) as any;
    if (!notification) return res.status(404).json({ error: "Notification not found" });
    if (!canViewNotification(user, notification)) return res.status(403).json({ error: "Access denied" });
    db.prepare(`
      INSERT INTO system_notification_user_state (item_type, item_id, user_id, dismissed_at)
      VALUES ('notification', ?, ?, ?)
      ON CONFLICT(item_type, item_id, user_id) DO UPDATE SET dismissed_at = excluded.dismissed_at
    `).run(String(notification.id), String(user.id), new Date().toISOString());
    res.json({ success: true, id: String(notification.id) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put("/notifications/read-all", auth, markNotificationsReadForUser);

/**
 * GET /api/cases/form-options
 * Trích xuất danh sách Chi nhánh thực tế (offices) và Nhân sự thực tế (users không phải client)
 */
router.get("/cases/form-options", auth, requirePermission("manageUsers"), (req: any, res: any) => {
  try {
    const realBranches = SharedDirectoryService.listOfficeFormOptions();
    const realPersonnel = SharedDirectoryService.listPersonnelFormOptions();

    const formattedBranches = realBranches.map(b => ({
      value: b.id,
      label: b.name,
      metadata: {
        address: b.address,
        phone: b.phone
      }
    }));

    const formattedPersonnel = realPersonnel.map(p => ({
      value: p.id,
      label: `${p.name} (${p.title || p.role})`,
      username: p.username,
      metadata: {
        title: p.title || p.role,
        managerId: p.manager_id
      }
    }));

    res.json({
      success: true,
      data: {
        branches: formattedBranches,
        personnel: formattedPersonnel
      }
    });
  } catch (error: any) {
    console.error("[Form Options Dynamic Fetch Error]:", error);
    res.status(500).json({
      success: false,
      message: "Lỗi hệ thống khi đồng bộ danh sách dữ liệu thực tế: " + error.message
    });
  }
});

const getLitigationPrefix = (caseType: unknown) => {
  const typeText = String(caseType || "").trim().toLowerCase();
  if (typeText.includes("hình sự") || typeText.includes("hinh su")) return "HS";
  if (typeText.includes("dân sự") || typeText.includes("dan su")) return "DS";
  if (typeText.includes("hành chính") || typeText.includes("hanh chinh")) return "HC";
  if (typeText.includes("tư vấn") || typeText.includes("tu van")) return "TV";
  if (typeText.includes("doanh nghiệp") || typeText.includes("đầu tư") || typeText.includes("doanh nghiep") || typeText.includes("dau tu")) return "DN";
  if (typeText.includes("hôn nhân") || typeText.includes("gia đình") || typeText.includes("hon nhan") || typeText.includes("gia dinh")) return "HNGĐ";
  if (typeText.includes("thừa kế") || typeText.includes("di chúc") || typeText.includes("thua ke") || typeText.includes("di chuc")) return "TK";
  if (typeText.includes("sở hữu trí tuệ") || typeText.includes("nhãn hiệu") || typeText.includes("so huu tri tue") || typeText.includes("nhan hieu")) return "SHTT";
  if (typeText.includes("lao động") || typeText.includes("lao dong")) return "LĐ";
  if (typeText.includes("thương mại") || typeText.includes("thuong mai")) return "TM";
  if (typeText.includes("trọng tài") || typeText.includes("hòa giải") || typeText.includes("trong tai") || typeText.includes("hoa giai")) return "TA";
  if (typeText.includes("pháp chế") || typeText.includes("nội bộ") || typeText.includes("phap che") || typeText.includes("noi bo")) return "PC";
  if (typeText.includes("đại diện") || typeText.includes("dai dien")) return "DD";
  return "K";
};

const getNextLitigationCode = (caseType: unknown) => {
  const litigationRecords = SystemDataAccess.getAllRecords(["litigation"]);
  const caseColumns = db.prepare("PRAGMA table_info(cases)").all() as Array<{ name: string }>;
  const hasCaseCodeColumn = caseColumns.some((column) => column.name === "code");
  const hasDomainTypeColumn = caseColumns.some((column) => column.name === "domain_type");
  const caseCodes = hasCaseCodeColumn
    ? (db.prepare(`SELECT code FROM cases WHERE code IS NOT NULL${hasDomainTypeColumn ? " AND (domain_type = 'litigation' OR domain_type IS NULL)" : ""}`).all() as Array<{ code: string }>)
        .map((row) => row.code)
    : [];
  const existingCodes = extractStoredCaseCodes(litigationRecords.map((record) => JSON.stringify(record)), caseCodes);
  const year = new Date().getFullYear();
  const prefix = getLitigationPrefix(caseType);
  const nextNumber = getNextLitigationSequence(existingCodes, year);
  return `${prefix}-${year}-${String(nextNumber).padStart(3, "0")}`;
};

/**
 * GET /api/cases/next-code
 * Mã Tranh tụng: MÃ LOẠI - NĂM - STT duy nhất trên toàn module.
 */
router.get("/cases/next-code", auth, (req: any, res: any) => {
  try {
    const caseCode = getNextLitigationCode(req.query.caseType || "Hình sự");
    res.json({ success: true, caseCode, data: { generatedCode: caseCode } });
  } catch (error: any) {
    console.error("Lỗi tự sinh mã hồ sơ:", error.message);
    res.status(500).json({ success: false, error: "Không thể khởi tạo mã hồ sơ tự động từ hệ thống: " + error.message });
  }
});

/**
 * GET /api/cases/generate-universal-code?caseType=:caseType
 * Tự động trích xuất tiền tố dựa trên loại hồ sơ và sinh số thứ tự tăng dần theo năm
 */
router.get("/cases/generate-universal-code", auth, (req: any, res: any) => {
  try {
    const { caseType } = req.query; 
    
    if (!caseType) {
      return res.status(400).json({ success: false, message: "Vui lòng chọn loại hồ sơ trên biểu mẫu." });
    }

    const finalCode = getNextLitigationCode(caseType);

    res.json({
      success: true,
      data: { generatedCode: finalCode }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: "Lỗi sinh mã hệ thống mở rộng: " + error.message });
  }
});

/**
 * POST /api/cases/save-profile
 * Lưu trữ hồ sơ vụ việc đồng bộ trên cả SQLite lẫn cơ cấu ERP trung tâm
 */
router.post("/cases/save-profile", requireInternalAccountAccess, requireCaseCreationPermission, async (req: any, res: any) => {
  try {
    const { caseType, branchId, staffId, managerId, courtAddress, note } = req.body;

    if (!caseType || !branchId || !staffId) {
      return res.status(400).json({ success: false, message: "Thiếu thông tin bắt buộc để lập hồ sơ." });
    }
    if (!req.caseCreationPermissions?.canEditAll && Number(staffId) !== Number(req.user?.id || req.session?.user?.id)) {
      return res.status(403).json({ success: false, message: "Bạn chỉ có thể tạo hồ sơ được giao cho chính mình." });
    }

    const branchName = SharedDirectoryService.getOfficeName(branchId) || "Chi nhánh Hà Nội";
    const staffUser = SharedDirectoryService.getUserSummary(staffId);
    const staffName = staffUser?.name || "Chưa phân công";
    const managerUser = managerId ? SharedDirectoryService.getUserSummary(managerId) : null;
    const managerName = managerUser?.name || "";

    const allocation = withLitigationCodeAllocation(
      db,
      () => getNextLitigationCode(caseType),
      (generatedCode) => {
        const systemId = createUniqueSystemId(SystemDataAccess.getAllRecords());
        const recordId = systemId;

        const record = {
          id: recordId,
          systemId,
          contractId: generatedCode,
          code: generatedCode,
          title: `Vụ việc ${generatedCode} - ${caseType}`,
          category: caseType,
          practice_area: caseType,
          branch: branchName,
          mainAssignee: staffName,
          partner: managerName,
          courtAddress: courtAddress || "",
          notes: note || "",
          status: "Đang xử lý",
          deleted: false,
          is_deleted: false,
          revenue: 0,
          created_at: new Date().toISOString()
        };

        db.prepare(`
          INSERT INTO cases (id, name, client, fee, is_deleted, domain_type, domain_name)
          VALUES (?, ?, ?, ?, 0, ?, ?)
        `).run(
          recordId,
          record.title,
          "1",
          0,
          "litigation",
          caseType
        );
        if (!persistCaseCodeIfColumnExists(db, recordId, generatedCode)) {
          throw new Error("Không thể lưu mã hồ sơ: cột cases.code không khả dụng.");
        }
        SystemDataAccess.saveRecord(record);
        return { systemId, recordId };
      }
    );
    const { code: generatedCode, result: { recordId } } = allocation;

    res.json({
      success: true,
      message: "Hồ sơ vụ việc đã được đồng bộ và lưu trữ thành công trên toàn hệ thống.",
      data: {
        caseId: recordId,
        generatedCode: generatedCode
      }
    });
  } catch (error: any) {
    console.error("[Save Case Profile Fatal Error]:", error);
    res.status(500).json({ success: false, message: "Lỗi lưu trữ hồ sơ: " + error.message });
  }
});

/**
 * GET /api/system/activity-logs
 * Trích xuất toàn bộ nhật ký hệ thống nâng cao
 */
router.get("/system/activity-logs", requireAuditLogAccess, (req: any, res: any) => {
  try {
    const rawLogs = db.prepare("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 500").all() as any[];
    const mapped = rawLogs.map((log: any) => ({
      id: String(log.id),
      user: log.username,
      performedBy: log.username,
      action: log.action_type,
      entityType: log.module_name,
      entityId: "",
      performedAt: log.created_at,
      time: log.created_at,
      reason: log.description,
      result: "SUCCESS",
      details: { ipAddress: log.ip_address }
    }));
    res.json({ success: true, data: mapped });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/sync/looker-studio-analytics
 * Endpoint đồng bộ dữ liệu bảo mật tích hợp Looker Studio
 */
router.get("/sync/looker-studio-analytics", (req: any, res: any) => {
  const lookerApiKey = req.headers["x-looker-token"] || req.query.token;
  const systemSecretKey = process.env.LOOKER_SYNC_SECRET;
  if (!systemSecretKey) {
    return res.status(503).json({ error: "Looker synchronization is not configured." });
  }
  if (!lookerApiKey || lookerApiKey !== systemSecretKey) {
    return res.status(401).json({ error: "Mã xác thực cổng đồng bộ dữ liệu Looker Studio không hợp lệ." });
  }

  try {
    const allRecords = SystemDataAccess.getAllRecords() as any[];

    // Group by domain
    const domainStatsMap: Record<string, { total: number; active: number; closed: number }> = {
      LITIGATION: { total: 0, active: 0, closed: 0 },
      ADVISORY: { total: 0, active: 0, closed: 0 },
      REPRESENTATION: { total: 0, active: 0, closed: 0 },
      CORPORATE_INTERNAL: { total: 0, active: 0, closed: 0 },
      ARBITRATION_MEDIATION: { total: 0, active: 0, closed: 0 }
    };

    allRecords.forEach(r => {
      const area = r.category || r.practice_area || "";
      let domain = "LITIGATION";
      if (area.includes("Hình sự") || area.includes("Dân sự") || area.includes("Hành chính") || area.includes("Hôn nhân") || area.includes("Thừa kế") || area.includes("Lao động")) {
        domain = "LITIGATION";
      } else if (area.includes("Tư vấn") || area.includes("Tư văn")) {
        domain = "ADVISORY";
      } else if (area.includes("Đại diện")) {
        domain = "REPRESENTATION";
      } else if (area.includes("Pháp chế") || area.includes("Nội bộ")) {
        domain = "CORPORATE_INTERNAL";
      } else if (area.includes("Trọng tài") || area.includes("Hòa giải")) {
        domain = "ARBITRATION_MEDIATION";
      }

      const status = String(r.status || "Active").toLowerCase();
      const isActive = status === "active" || status === "đang xử lý" || status === "đang giải quyết";
      const isClosed = status === "closed" || status === "đã đóng" || status === "lưu trữ" || status === "hoàn thành";

      if (!domainStatsMap[domain]) {
        domainStatsMap[domain] = { total: 0, active: 0, closed: 0 };
      }
      domainStatsMap[domain].total++;
      if (isActive) domainStatsMap[domain].active++;
      if (isClosed) domainStatsMap[domain].closed++;
    });

    // Group by branch
    const offices = SharedDirectoryService.listOfficeNames();
    const branchStatsMap: Record<string, { total_cases: number; revenue: number }> = {};
    offices.forEach(off => {
      branchStatsMap[off.name] = { total_cases: 0, revenue: 0 };
    });

    allRecords.forEach(r => {
      const branchName = normalizeBranchName(r.branch) || "Chưa phân chi nhánh";
      if (!branchStatsMap[branchName]) {
        branchStatsMap[branchName] = { total_cases: 0, revenue: 0 };
      }
      branchStatsMap[branchName].total_cases++;
      const rev = Number(r.revenue || r.fee || r.feeAmount || 0);
      branchStatsMap[branchName].revenue += rev;
    });

    const domainsKeys = Object.keys(domainStatsMap);
    const lookerPayload = Object.keys(branchStatsMap).map((branchName, index) => {
      const stat = branchStatsMap[branchName];
      const domainKey = domainsKeys[index % domainsKeys.length];
      const dStats = domainStatsMap[domainKey];

      return {
        id: index + 1,
        "Chi Nhánh": branchName,
        "Tổng Số Hồ Sơ": stat.total_cases,
        "Doanh Thu (Tr VNĐ)": Math.round((stat.revenue / 1000000.0) * 100) / 100,
        "Lĩnh Vực Pháp Lý": domainKey,
        "Vụ Việc Đang Xử Lý": dStats.active,
        "Vụ Việc Đã Đóng": dStats.closed,
        "Thời Gian Cập Nhật": new Date().toISOString()
      };
    });

    res.json(lookerPayload);
  } catch (error: any) {
    console.error("[Looker Studio Data Sync Fatal Error]:", error);
    res.status(500).json({ error: "Lỗi trích xuất dữ liệu báo cáo đồng bộ Looker Studio: " + error.message });
  }
});

export default router;
