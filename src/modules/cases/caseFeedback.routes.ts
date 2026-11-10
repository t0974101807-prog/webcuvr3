import { randomUUID } from "node:crypto";
import { Router } from "express";
import db from "../../db/database";
import { auth, checkResourceAccess, getAccountType } from "../../middleware/auth";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { getCaseProgressSummary, isCaseCompletionStatus } from "./caseProgress";
import { isCaseFeedbackPortalOpen } from "./caseFeedbackSchema";

const router = Router();
const MAX_FEEDBACK_LENGTH = 20_000;
const MAX_REWARD_AMOUNT = 1_000_000_000;

function getCase(caseId: string): any | null {
  const record = SystemDataAccess.getRecordById(caseId);
  if (!record) return null;
  return record && typeof record === "object" && "data" in record
    ? (record as any).data || record
    : record;
}

function normalizeName(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .trim()
    .toLowerCase();
}

function isPrimaryLawyer(user: any, record: any): boolean {
  const primaryId = Number(record?.mainAssigneeId || record?.primaryLawyerId || 0);
  if (primaryId > 0) return primaryId === Number(user?.id);
  const primaryName = normalizeName(record?.mainAssignee);
  return Boolean(primaryName) && [
    normalizeName(user?.name),
    normalizeName(user?.username),
  ].includes(primaryName);
}

function isCompleted(record: any): boolean {
  return isCaseCompletionStatus(record?.status || record?.workStatus)
    || getCaseProgressSummary(record?.progressSteps).isComplete;
}

function canAccessCase(user: any, caseId: string, record: any): boolean {
  return getAccountType(user) === "INTERNAL"
    && (isPrimaryLawyer(user, record) || checkResourceAccess(user, "record", caseId));
}

function getUser(req: any) {
  return req.user || req.session?.user;
}

router.get("/cases/:caseId/collaboration", auth, (req: any, res: any) => {
  const user = getUser(req);
  const caseId = String(req.params.caseId || "").trim();
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ error: "Chỉ nhân sự nội bộ được truy cập cổng góp ý hồ sơ." });
  }

  const record = getCase(caseId);
  if (!record) return res.status(404).json({ error: "Không tìm thấy hồ sơ." });
  if (!canAccessCase(user, caseId, record)) {
    return res.status(403).json({ error: "Bạn không có quyền truy cập hồ sơ này." });
  }

  try {
    const feedback = db.prepare(`
      SELECT case_feedback.id, case_feedback.author_id AS authorId,
             case_feedback.author_name AS authorName, case_feedback.content,
             case_feedback.created_at AS createdAt,
             case_feedback.is_used AS isUsed,
             case_feedback.used_at AS usedAt,
             case_feedback.used_by_id AS usedById,
             used_user.name AS usedByName,
             case_feedback.reward_amount AS rewardAmount,
             case_feedback.rewarded_at AS rewardedAt,
             case_feedback.rewarded_by_id AS rewardedById,
             rewarded_user.name AS rewardedByName
      FROM case_feedback
      LEFT JOIN users AS used_user ON used_user.id = case_feedback.used_by_id
      LEFT JOIN users AS rewarded_user ON rewarded_user.id = case_feedback.rewarded_by_id
      WHERE case_feedback.case_id = ?
      ORDER BY case_feedback.created_at DESC
    `).all(caseId);
    const portal = db.prepare(`
      SELECT opened_by_id AS openedById, opened_by_name AS openedByName,
             opened_at AS openedAt, updated_at AS updatedAt
      FROM case_feedback_portals
      WHERE case_id = ?
    `).get(caseId) as {
      openedById?: number;
      openedByName?: string;
      openedAt?: string;
      updatedAt?: string;
    } | undefined;
    const files = db.prepare(`
      SELECT id, filename
      FROM files
      WHERE case_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
      ORDER BY filename COLLATE NOCASE
    `).all(caseId);
    const portalOpen = isCaseFeedbackPortalOpen(caseId);
    const completed = isCompleted(record);
    const isPrimary = isPrimaryLawyer(user, record);
    return res.json({
      isOpen: portalOpen,
      isPrimary,
      isCompleted: completed,
      portal,
      canSubmit: portalOpen && !completed,
      progress: getCaseProgressSummary(record.progressSteps),
      feedback,
      files,
    });
  } catch (error) {
    console.error("[Case feedback] Failed to load collaboration data:", error);
    return res.status(500).json({ error: "Không thể tải dữ liệu góp ý hồ sơ." });
  }
});

router.put("/cases/:caseId/collaboration", auth, (req: any, res: any) => {
  const user = getUser(req);
  const caseId = String(req.params.caseId || "").trim();
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ error: "Chỉ nhân sự nội bộ được quản lý cổng góp ý." });
  }

  const record = getCase(caseId);
  if (!record) return res.status(404).json({ error: "Không tìm thấy hồ sơ." });
  if (!isPrimaryLawyer(user, record)) {
    return res.status(403).json({ error: "Chỉ luật sư phụ trách chính được bật hoặc đóng cổng góp ý." });
  }
  if (typeof req.body?.isOpen !== "boolean") {
    return res.status(400).json({ error: "Trạng thái cổng góp ý không hợp lệ." });
  }

  const now = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO case_feedback_portals
        (case_id, is_open, opened_by_id, opened_by_name, opened_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(case_id) DO UPDATE SET
        is_open = excluded.is_open,
        opened_by_id = excluded.opened_by_id,
        opened_by_name = excluded.opened_by_name,
        opened_at = CASE WHEN excluded.is_open = 1 THEN excluded.opened_at ELSE case_feedback_portals.opened_at END,
        updated_at = excluded.updated_at
    `).run(
      caseId,
      req.body.isOpen ? 1 : 0,
      Number(user.id),
      String(user.name || user.username || "Nhân sự"),
      now,
      now,
    );
    return res.json({ success: true, isOpen: req.body.isOpen });
  } catch (error) {
    console.error("[Case feedback] Failed to update collaboration portal:", error);
    return res.status(500).json({ error: "Không thể cập nhật cổng góp ý." });
  }
});

router.post("/cases/:caseId/feedback", auth, (req: any, res: any) => {
  const user = getUser(req);
  const caseId = String(req.params.caseId || "").trim();
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ error: "Chỉ nhân sự nội bộ được góp ý hồ sơ." });
  }
  const record = getCase(caseId);
  if (!record) return res.status(404).json({ error: "Không tìm thấy hồ sơ." });
  if (!canAccessCase(user, caseId, record)) {
    return res.status(403).json({ error: "Bạn không có quyền truy cập hồ sơ này." });
  }
  if (!isCaseFeedbackPortalOpen(caseId)) {
    return res.status(409).json({ error: "Luật sư phụ trách chưa mở cổng góp ý." });
  }
  if (isCompleted(record)) {
    return res.status(409).json({ error: "Hồ sơ đã hoàn thành, không thể gửi góp ý mới." });
  }
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content || content.length > MAX_FEEDBACK_LENGTH) {
    return res.status(400).json({ error: `Nội dung góp ý phải từ 1 đến ${MAX_FEEDBACK_LENGTH} ký tự.` });
  }

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO case_feedback (id, case_id, author_id, author_name, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      caseId,
      Number(user.id),
      String(user.name || user.username || "Nhân sự"),
      content,
      createdAt,
    );
    return res.status(201).json({
      id,
      authorId: Number(user.id),
      authorName: String(user.name || user.username || "Nhân sự"),
      content,
      createdAt,
      isUsed: 0,
      rewardAmount: 0,
    });
  } catch (error) {
    console.error("[Case feedback] Failed to save feedback:", error);
    return res.status(500).json({ error: "Không thể lưu góp ý." });
  }
});

router.patch("/cases/:caseId/feedback/:feedbackId", auth, (req: any, res: any) => {
  const user = getUser(req);
  const caseId = String(req.params.caseId || "").trim();
  if (getAccountType(user) !== "INTERNAL") {
    return res.status(403).json({ error: "Chỉ nhân sự nội bộ được quản lý ghi nhận góp ý." });
  }
  const record = getCase(caseId);
  if (!record) return res.status(404).json({ error: "Không tìm thấy hồ sơ." });
  if (!isPrimaryLawyer(user, record)) {
    return res.status(403).json({ error: "Chỉ luật sư phụ trách chính được ghi nhận việc sử dụng góp ý và khoản thưởng." });
  }

  const isUsed = req.body?.isUsed;
  const rewardAmount = req.body?.rewardAmount;
  if (typeof isUsed !== "boolean"
    || !Number.isSafeInteger(rewardAmount)
    || rewardAmount < 0
    || rewardAmount > MAX_REWARD_AMOUNT) {
    return res.status(400).json({ error: "Trạng thái sử dụng hoặc khoản thưởng không hợp lệ." });
  }
  if (rewardAmount > 0 && (!isUsed || !isCompleted(record))) {
    return res.status(409).json({ error: "Chỉ có thể thiết lập thưởng cho góp ý đã sử dụng sau khi hồ sơ hoàn thành." });
  }

  const now = new Date().toISOString();
  try {
    const result = db.prepare(`
      UPDATE case_feedback
      SET is_used = ?,
          used_at = CASE WHEN ? = 1 THEN COALESCE(used_at, ?) ELSE NULL END,
          used_by_id = CASE WHEN ? = 1 THEN ? ELSE NULL END,
          reward_amount = ?,
          rewarded_at = CASE WHEN ? > 0 THEN COALESCE(rewarded_at, ?) ELSE NULL END,
          rewarded_by_id = CASE WHEN ? > 0 THEN ? ELSE NULL END
      WHERE id = ? AND case_id = ?
    `).run(
      isUsed ? 1 : 0,
      isUsed ? 1 : 0,
      now,
      isUsed ? 1 : 0,
      Number(user.id),
      rewardAmount,
      rewardAmount,
      now,
      rewardAmount,
      Number(user.id),
      req.params.feedbackId,
      caseId,
    );
    if (result.changes === 0) return res.status(404).json({ error: "Không tìm thấy góp ý trong hồ sơ này." });
    const updated = db.prepare(`
      SELECT id, is_used AS isUsed, used_at AS usedAt,
             reward_amount AS rewardAmount, rewarded_at AS rewardedAt
      FROM case_feedback WHERE id = ?
    `).get(req.params.feedbackId);
    return res.json({ success: true, feedback: updated });
  } catch (error) {
    console.error("[Case feedback] Failed to update feedback review:", error);
    return res.status(500).json({ error: "Không thể cập nhật ghi nhận góp ý." });
  }
});

export default router;
