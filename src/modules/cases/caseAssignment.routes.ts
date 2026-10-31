import { randomInt, randomUUID } from "node:crypto";
import { Router } from "express";
import db from "../../db/database";
import { getDomainDb } from "../../db/DatabaseManager";
import { emitDomainRecordChange } from "../../domain/events/domainRecordEvents";
import { auth, requireRoles } from "../../middleware/auth";
import { mapCategoryToDomain, SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { mapRoleToDb } from "../../utils/role";
import {
  normalizeAssignmentArea,
  orderCasesForAssignment,
  planRoleAssignments,
  type AssignmentMode,
  type AssignmentStaff,
  MAX_CASE_ASSIGNMENT_BATCH,
} from "./caseAssignment";

const router = Router();
const canManageAssignments = requireRoles(
  "admin",
  "director",
  "deputyDirector",
  "manager",
  "head_of_department",
  "controller",
);
const assignmentDomains = ["arbitration", "compliance", "consultation", "litigation", "representation"] as const;

class AssignmentRequestError extends Error {
  constructor(readonly statusCode: 404 | 422, message: string) {
    super(message);
  }
}

function runAssignmentTransaction<T>(work: () => T): T {
  const previousSyncState = (db as any).isSyncingFromFirestore;
  (db as any).isSyncingFromFirestore = true;
  try {
    // Lock all source databases before reading load/cursor state and applying the batch.
    const databases = [db, ...assignmentDomains.map((domain) => getDomainDb(domain))];
    let execute: () => T = work;
    for (const connection of databases.reverse()) {
      const next = execute;
      const transaction = connection.transaction(next);
      execute = () => transaction.immediate();
    }
    return execute();
  } finally {
    (db as any).isSyncingFromFirestore = previousSyncState;
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS case_assignment_round_robin (
    role TEXT NOT NULL,
    scope_key TEXT NOT NULL,
    next_user_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (role, scope_key)
  )
`);

function isActiveRecord(record: any): boolean {
  return record.is_deleted !== true
    && record.is_deleted !== 1
    && record.deleted !== true
    && record.deleted !== 1
    && String(record.status || "").toUpperCase() !== "TRASHED";
}

function getEligibleStaff(): { lawyers: AssignmentStaff[]; specialists: AssignmentStaff[] } {
  const rows = db.prepare(`
    SELECT id, username, name, role, practice_areas, account_type
    FROM users
    WHERE COALESCE(UPPER(account_type), 'INTERNAL') = 'INTERNAL'
    ORDER BY id ASC
  `).all() as Array<Record<string, unknown>>;
  const candidates = rows.flatMap((row) => {
    const role = mapRoleToDb(String(row.role || ""));
    if (role !== "lawyer" && role !== "specialist") return [];
    const name = String(row.name || row.username || "").trim();
    const username = String(row.username || "").trim();
    if (!name || !username) return [];
    return [{
      id: row.id as string | number,
      username,
      name,
      practice_areas: typeof row.practice_areas === "string" ? row.practice_areas : "",
      role,
    }];
  });
  return {
    lawyers: candidates.filter((person) => person.role === "lawyer"),
    specialists: candidates.filter((person) => person.role === "specialist"),
  };
}

function getInitialLoad(records: readonly any[], staff: readonly AssignmentStaff[], field: "mainAssignee" | "assignee2") {
  const staffByName = new Map(staff.map((person) => [normalizeAssignmentArea(person.name), person.name]));
  const staffByUsername = new Map(staff.map((person) => [normalizeAssignmentArea(person.username), person.name]));
  const loads = new Map(staff.map((person) => [person.name, 0]));
  for (const record of records) {
    const assignedName = normalizeAssignmentArea(record[field]);
    const staffName = staffByName.get(assignedName) || staffByUsername.get(assignedName);
    if (staffName) loads.set(staffName, (loads.get(staffName) || 0) + 1);
  }
  return loads;
}

function readCursors(role: "lawyer" | "specialist"): Map<string, string> {
  const rows = db.prepare(
    "SELECT scope_key, next_user_id FROM case_assignment_round_robin WHERE role = ?",
  ).all(role) as Array<{ scope_key: string; next_user_id: string }>;
  return new Map(rows.map((row) => [row.scope_key, row.next_user_id]));
}

router.get("/options", canManageAssignments, (_req, res) => {
  try {
    const records = SystemDataAccess.getAllRecords()
      .filter(isActiveRecord)
      .map((record: any) => ({
        id: String(record.id || ""),
        systemId: String(record.systemId || record.system_id || ""),
        title: String(record.title || record.name || "Hồ sơ chưa có tiêu đề"),
        client: String(record.client || ""),
        category: String(record.practice_area || record.category || record.module || ""),
        status: String(record.status || ""),
        mainAssignee: String(record.mainAssignee || ""),
        specialistAssignee: String(record.assignee2 || ""),
      }))
      .filter((record) => record.id);
    const staff = getEligibleStaff();
    return res.json({ success: true, records, ...staff });
  } catch (error) {
    console.error("GET /api/case-assignments/options failed:", error);
    return res.status(500).json({ success: false, error: "Không thể tải hồ sơ và nhân sự phân công." });
  }
});

router.post("/distribute", canManageAssignments, (req: any, res) => {
  const body = req.body || {};
  const requestedIds: unknown[] = Array.isArray(body.caseIds) ? body.caseIds : [];
  const ids = Array.from(new Set(requestedIds.flatMap((id) =>
    typeof id === "string" && id.trim() ? [id.trim()] : [],
  )));
  const lawyerMode = body.lawyerMode as AssignmentMode;
  const specialistMode = body.specialistMode as AssignmentMode;
  const caseOrder = body.caseOrder as AssignmentMode;
  if (
    !ids.length || ids.length > MAX_CASE_ASSIGNMENT_BATCH
    || !["area", "random"].includes(lawyerMode)
    || !["area", "random"].includes(specialistMode)
    || !["area", "random"].includes(caseOrder)
  ) {
    return res.status(422).json({
      success: false,
      error: `Chọn từ 1 đến ${MAX_CASE_ASSIGNMENT_BATCH} hồ sơ và phương thức phân công hợp lệ cho luật sư, chuyên viên và thứ tự hồ sơ.`,
    });
  }

  try {
    const currentUser = req.user || req.session?.user;
    const performedBy = String(currentUser?.name || currentUser?.username || "Quản trị viên");
    const now = new Date().toISOString();
    const emitAuditEvent = req.app.get("io");
    const changedRecords: any[] = [];
    const assignments = runAssignmentTransaction(() => {
      const allRecords = SystemDataAccess.getAllRecords();
      const activeRecords = allRecords.filter(isActiveRecord);
      const recordById = new Map<string, any>(activeRecords.map((record: any) => [String(record.id || ""), record]));
      const selectedRecords = ids.map((id) => recordById.get(id));
      if (selectedRecords.some((record) => !record)) {
        throw new AssignmentRequestError(404, "Một hoặc nhiều hồ sơ đã bị xóa hoặc không còn tồn tại. Hãy tải lại danh sách.");
      }

      const staff = getEligibleStaff();
      if (!staff.lawyers.length || !staff.specialists.length) {
        throw new AssignmentRequestError(422,
          `Cần ít nhất một tài khoản nội bộ vai trò luật sư và một tài khoản nội bộ vai trò chuyên viên (hiện có ${staff.lawyers.length} luật sư, ${staff.specialists.length} chuyên viên).`,
        );
      }

      const orderedRecords = orderCasesForAssignment(
        selectedRecords as any[],
        caseOrder,
        (maximum) => randomInt(maximum),
      );
      const lawyerCursors = readCursors("lawyer");
      const specialistCursors = readCursors("specialist");
      const lawyerAssignments = planRoleAssignments(
        orderedRecords,
        staff.lawyers,
        lawyerMode,
        "lawyer",
        lawyerCursors,
        getInitialLoad(activeRecords, staff.lawyers, "mainAssignee"),
        (maximum) => randomInt(maximum),
      );
      const specialistAssignments = planRoleAssignments(
        orderedRecords,
        staff.specialists,
        specialistMode,
        "specialist",
        specialistCursors,
        getInitialLoad(activeRecords, staff.specialists, "assignee2"),
        (maximum) => randomInt(maximum),
      );
      const lawyersByCase = new Map(lawyerAssignments.map((assignment) => [assignment.caseId, assignment]));
      const specialistsByCase = new Map(specialistAssignments.map((assignment) => [assignment.caseId, assignment]));
      const updateCursor = db.prepare(`
        INSERT INTO case_assignment_round_robin (role, scope_key, next_user_id, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(role, scope_key) DO UPDATE SET
          next_user_id = excluded.next_user_id,
          updated_at = excluded.updated_at
      `);

      const results = orderedRecords.map((record: any) => {
        const id = String(record.id);
        const lawyer = lawyersByCase.get(id);
        const specialist = specialistsByCase.get(id);
        if (!lawyer || !specialist) throw new Error(`Phân công hồ sơ ${id} chưa đầy đủ.`);
        const oldMainAssignee = String(record.mainAssignee || "");
        const oldSpecialistAssignee = String(record.assignee2 || "");
        const relatedStaff: string[] = Array.isArray(record.relatedStaff) ? record.relatedStaff.map(String) : [];
        const nextRelatedStaff = relatedStaff
          .filter((name) => name !== oldMainAssignee && name !== oldSpecialistAssignee);
        for (const name of [lawyer.staff.name, specialist.staff.name]) {
          if (!nextRelatedStaff.includes(name)) nextRelatedStaff.push(name);
        }
        const updatedRecord = {
          ...record,
          mainAssignee: lawyer.staff.name,
          assignee2: specialist.staff.name,
          relatedStaff: nextRelatedStaff,
          assignmentUpdatedAt: now,
          assignmentUpdatedBy: performedBy,
        };
        SystemDataAccess.saveRecord(updatedRecord, false);
        changedRecords.push(updatedRecord);

        db.prepare(`
          INSERT INTO audit_logs
            (id, user, action, entityType, entityId, performedBy, performedAt, reason, result, time, details)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          randomUUID(),
          performedBy,
          "CASE_AUTO_ASSIGN",
          "erp_records",
          id,
          performedBy,
          now,
          "Phân công hồ sơ theo lĩnh vực hoặc ngẫu nhiên.",
          "SUCCESS",
          now,
          JSON.stringify({
            old: { lawyer: oldMainAssignee, specialist: oldSpecialistAssignee },
            assigned: { lawyer: lawyer.staff.name, specialist: specialist.staff.name },
            modes: { lawyer: lawyerMode, specialist: specialistMode, caseOrder },
            areaFallback: { lawyer: lawyer.areaFallback, specialist: specialist.areaFallback },
          }),
        );
        return {
          caseId: id,
          title: String(record.title || record.name || ""),
          category: String(record.practice_area || record.category || record.module || ""),
          lawyer: lawyer.staff.name,
          specialist: specialist.staff.name,
          areaFallback: { lawyer: lawyer.areaFallback, specialist: specialist.areaFallback },
        };
      });

      if (lawyerMode === "area") {
        for (const [scope, userId] of lawyerCursors) updateCursor.run("lawyer", scope, userId, now);
      }
      if (specialistMode === "area") {
        for (const [scope, userId] of specialistCursors) updateCursor.run("specialist", scope, userId, now);
      }
      return results;
    });
    for (const record of changedRecords) {
      emitDomainRecordChange({
        action: "upsert",
        domain: mapCategoryToDomain(record.category || record.practice_area),
        id: String(record.id),
        data: record,
      });
    }
    if (emitAuditEvent) {
      emitAuditEvent.to("audit_viewers").emit("activity_log_created", { action: "CASE_AUTO_ASSIGN" });
    }
    return res.json({ success: true, assignments, count: assignments.length });
  } catch (error) {
    if (error instanceof AssignmentRequestError) {
      return res.status(error.statusCode).json({ success: false, error: error.message });
    }
    console.error("POST /api/case-assignments/distribute failed:", error);
    return res.status(500).json({ success: false, error: "Không thể xác nhận đầy đủ kết quả phân công. Hãy tải lại danh sách trước khi thử lại." });
  }
});

export default router;
