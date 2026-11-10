import { Router } from "express";
import db from "../../db/database";
import { requireInternalAccountAccess } from "../cases/auditLogAccess";
import {
  canReviewQaEvaluations,
  findUniqueQaStaff,
  getQaEvaluationReadScope,
} from "../../utils/qualityAssurance";

const router = Router();

function getAuthenticatedQaUser(req: any) {
  const authenticatedUser = req.user || req.session?.user;
  if (!authenticatedUser) return null;

  if (authenticatedUser.id !== undefined && authenticatedUser.id !== null) {
    return db.prepare(`
      SELECT id, username, name, role
      FROM users WHERE id = ?
    `).get(authenticatedUser.id) as any || null;
  }

  if (authenticatedUser.username) {
    return db.prepare(`
      SELECT id, username, name, role
      FROM users WHERE username = ? LIMIT 1
    `).get(authenticatedUser.username) as any || null;
  }

  return null;
}

function getQaStaffDirectory() {
  return db.prepare(`
    SELECT id, name FROM users
    WHERE UPPER(COALESCE(account_type, 'INTERNAL')) NOT IN ('CUSTOMER', 'PARTNER')
      AND LOWER(COALESCE(role, '')) NOT IN ('user', 'client', 'customer', 'partner')
      AND name IS NOT NULL AND TRIM(name) <> ''
  `).all() as { id: number | string; name: string | null }[];
}

function findQaStaffById(userId: string | number) {
  return db.prepare(`
    SELECT id, name FROM users
    WHERE id = ? AND UPPER(COALESCE(account_type, 'INTERNAL')) NOT IN ('CUSTOMER', 'PARTNER')
      AND LOWER(COALESCE(role, '')) NOT IN ('user', 'client', 'customer', 'partner')
      AND name IS NOT NULL AND TRIM(name) <> ''
  `).get(userId) as { id: number | string; name: string } | undefined;
}

function resolveQaEvaluationStaff(payload: Record<string, any>) {
  const explicitUserId = String(payload.staff_user_id ?? "").trim();
  if (explicitUserId) return findQaStaffById(explicitUserId) || null;

  const callId = String(payload.call_id ?? "").trim();
  if (callId) {
    const call = db.prepare("SELECT employee_id, staffName FROM voip_calls WHERE id = ?").get(callId) as {
      employee_id?: string | null;
      staffName?: string | null;
    } | undefined;
    if (call) {
      const staffDirectory = getQaStaffDirectory();
      const callStaffId = String(call.employee_id ?? "").trim();
      if (callStaffId) {
        const staffById = findQaStaffById(callStaffId);
        if (staffById) return staffById;
        const staffByName = findUniqueQaStaff(callStaffId, staffDirectory);
        if (staffByName) return staffByName;
      }
      return findUniqueQaStaff(call.staffName ?? undefined, staffDirectory);
    }
  }

  return findUniqueQaStaff(payload.staff_name, getQaStaffDirectory());
}

function normalizeViolation(value: unknown): 0 | 1 | null {
  if (value === undefined || value === null || value === false || value === 0 || value === "false" || value === "0") {
    return 0;
  }
  if (value === true || value === 1 || value === "true" || value === "1") return 1;
  return null;
}

router.post("/qa-evaluation", requireInternalAccountAccess, (req, res) => {
  try {
    const actor = getAuthenticatedQaUser(req);
    if (!actor || !canReviewQaEvaluations(actor.role)) {
      return res.status(403).json({ success: false, error: "Bạn không có quyền ghi đánh giá QC." });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const evaluationId = typeof body.id === "string" || typeof body.id === "number"
      ? String(body.id).trim()
      : "";
    if (
      !evaluationId
      || evaluationId.length > 128
      || (typeof body.id === "number" && !Number.isFinite(body.id))
      || (body.staff_user_id != null && typeof body.staff_user_id !== "string" && typeof body.staff_user_id !== "number")
      || (body.call_id != null && typeof body.call_id !== "string" && typeof body.call_id !== "number")
      || (typeof body.score === "string" && body.score.length > 64)
      || (typeof body.score === "number" && !Number.isFinite(body.score))
    ) {
      return res.status(422).json({ success: false, error: "Mã đánh giá QC không hợp lệ." });
    }

    const targetStaff = resolveQaEvaluationStaff(body);
    if (!targetStaff) {
      return res.status(422).json({
        success: false,
        error: "Không xác định được nhân viên duy nhất cho đánh giá QC.",
      });
    }

    const violationValue = normalizeViolation(body.has_violation);
    if (violationValue === null) {
      return res.status(422).json({ success: false, error: "Giá trị vi phạm không hợp lệ." });
    }
    if (
      body.violated_keywords !== undefined
      && typeof body.violated_keywords !== "string"
      && (!Array.isArray(body.violated_keywords) || !body.violated_keywords.every((keyword: unknown) => typeof keyword === "string"))
    ) {
      return res.status(422).json({ success: false, error: "Danh sách từ khóa QC không hợp lệ." });
    }
    if (
      body.audited_at !== undefined
      && (typeof body.audited_at !== "string" || body.audited_at.length > 64)
    ) {
      return res.status(422).json({ success: false, error: "Thời điểm đánh giá QC không hợp lệ." });
    }
    const auditedAt = typeof body.audited_at === "string" && body.audited_at.trim()
      ? body.audited_at
      : new Date().toISOString();
    if (!Number.isFinite(Date.parse(auditedAt))) {
      return res.status(422).json({ success: false, error: "Thời điểm đánh giá QC không hợp lệ." });
    }

    const callId = body.call_id == null ? null : String(body.call_id).trim();
    const keywordsValue = typeof body.violated_keywords === "string"
      ? body.violated_keywords
      : JSON.stringify(body.violated_keywords || []);
    const detailsValue = typeof body.details === "string" || body.details == null
      ? body.details || null
      : JSON.stringify(body.details);
    if (
      (typeof body.score !== "string" && typeof body.score !== "number" && body.score != null)
      || (typeof detailsValue === "string" && detailsValue.length > 10_000)
      || keywordsValue.length > 10_000
    ) {
      return res.status(422).json({ success: false, error: "Nội dung đánh giá QC vượt giới hạn hoặc không hợp lệ." });
    }

    db.prepare(`
      INSERT INTO quality_assurance_evaluations
        (id, call_id, staff_user_id, staff_name, score, has_violation, violated_keywords, audited_at, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        call_id = excluded.call_id,
        staff_user_id = excluded.staff_user_id,
        staff_name = excluded.staff_name,
        score = excluded.score,
        has_violation = excluded.has_violation,
        violated_keywords = excluded.violated_keywords,
        audited_at = excluded.audited_at,
        details = excluded.details
    `).run(
      evaluationId,
      callId || null,
      String(targetStaff.id),
      targetStaff.name,
      body.score == null ? null : String(body.score),
      violationValue,
      keywordsValue,
      auditedAt,
      detailsValue,
    );
    return res.json({ success: true });
  } catch (error) {
    console.error("[SystemQA] Failed to save evaluation:", error);
    return res.status(500).json({ success: false, error: "Không thể lưu đánh giá QC." });
  }
});

router.get("/qa-evaluations", requireInternalAccountAccess, (req, res) => {
  try {
    const actor = getAuthenticatedQaUser(req);
    const scope = getQaEvaluationReadScope(actor?.role, actor?.id);
    if (!scope) {
      return res.status(403).json({ success: false, error: "Không xác định được phạm vi đánh giá QC." });
    }

    let rows;
    if (scope.kind === "all") {
      const staffName = typeof req.query.staffName === "string" ? req.query.staffName.trim() : "";
      const query = staffName
        ? "SELECT * FROM quality_assurance_evaluations WHERE staff_name = ? ORDER BY audited_at DESC LIMIT 50"
        : "SELECT * FROM quality_assurance_evaluations ORDER BY audited_at DESC LIMIT 50";
      rows = staffName ? db.prepare(query).all(staffName) : db.prepare(query).all();
    } else {
      rows = db.prepare(`
        SELECT * FROM quality_assurance_evaluations
        WHERE CAST(staff_user_id AS TEXT) = ?
        ORDER BY audited_at DESC LIMIT 50
      `).all(scope.userId);
    }
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error("[SystemQA] Failed to load evaluations:", error);
    return res.status(500).json({ success: false, error: "Không thể tải đánh giá QC." });
  }
});

export default router;
