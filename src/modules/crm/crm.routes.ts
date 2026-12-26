import { randomUUID } from "node:crypto";
import { Router } from "express";
import db from "../../db/database";
import { auth, getAccountType } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";

const router = Router();
const stages = new Set(["new", "contacted", "consultation", "proposal", "won", "lost"]);
const activityTypes = new Set(["note", "call", "email", "meeting", "proposal", "follow_up"]);

type Lead = {
  id: string;
  owner_id: number;
  converted_entity_type: string | null;
  converted_entity_id: string | null;
};

function isInternal(req: any, res: any): boolean {
  if (getAccountType(req.user || req.session?.user) === "INTERNAL") return true;
  res.status(403).json({ success: false, error: "Chỉ tài khoản nội bộ được truy cập CRM." });
  return false;
}

function canViewAll(req: any): boolean {
  const role = mapRoleToDb(req.user?.role || req.session?.user?.role);
  if (role === "admin") return true;
  const permissions = db.prepare("SELECT viewAllRecords FROM role_permissions WHERE role = ?").get(role) as
    { viewAllRecords?: number } | undefined;
  return Boolean(permissions?.viewAllRecords);
}

function getLeadForUser(req: any, res: any, id: string): Lead | undefined {
  const lead = db.prepare("SELECT id, owner_id, converted_entity_type, converted_entity_id FROM crm_leads WHERE id = ?")
    .get(id) as Lead | undefined;
  if (!lead || (lead.owner_id !== Number(req.user?.id) && !canViewAll(req))) {
    res.status(404).json({ success: false, error: "Không tìm thấy lead." });
    return undefined;
  }
  return lead;
}

function readOptionalText(value: unknown, maxLength: number): string | undefined | null {
  if (value === undefined) return undefined;
  if (value === null) return "";
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.trim();
}

const requireCrmAuth = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (isInternal(req, res)) next();
  });
};

router.get("/crm/leads", requireCrmAuth, (req: any, res: any) => {
  try {
    const queryText = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    const stage = typeof req.query.stage === "string" ? req.query.stage : "";
    if (stage && !stages.has(stage)) {
      return res.status(400).json({ success: false, error: "Trạng thái lead không hợp lệ." });
    }

    const filters = [];
    const params: (number | string)[] = [];
    if (!canViewAll(req)) {
      filters.push("owner_id = ?");
      params.push(Number(req.user.id));
    }
    if (stage) {
      filters.push("stage = ?");
      params.push(stage);
    }
    if (queryText) {
      filters.push("(name LIKE ? OR organization LIKE ? OR phone LIKE ? OR email LIKE ?)");
      const pattern = `%${queryText}%`;
      params.push(pattern, pattern, pattern, pattern);
    }
    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const leads = db.prepare(`
      SELECT id, name, organization, phone, email, source, service_interest, notes, stage,
             owner_id, next_follow_up_at, converted_entity_type, converted_entity_id,
             created_at, updated_at
      FROM crm_leads ${where}
      ORDER BY CASE WHEN next_follow_up_at IS NULL THEN 1 ELSE 0 END,
               next_follow_up_at ASC, updated_at DESC
      LIMIT 200
    `).all(...params);
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: leads });
  } catch (error) {
    console.error("[CRM] Failed to list leads:", error);
    return res.status(500).json({ success: false, error: "Không thể tải danh sách lead." });
  }
});

router.post("/crm/leads", requireCrmAuth, (req: any, res: any) => {
  const name = readOptionalText(req.body?.name, 160);
  const organization = readOptionalText(req.body?.organization, 160);
  const phone = readOptionalText(req.body?.phone, 50);
  const email = readOptionalText(req.body?.email, 254);
  const source = readOptionalText(req.body?.source, 100);
  const serviceInterest = readOptionalText(req.body?.service_interest, 160);
  const notes = readOptionalText(req.body?.notes, 4000);
  const followUp = readOptionalText(req.body?.next_follow_up_at, 40);
  if (name === null || !name || organization === null || phone === null || email === null ||
      source === null || serviceInterest === null || notes === null || followUp === null) {
    return res.status(400).json({ success: false, error: "Thông tin lead không hợp lệ." });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: "Email không hợp lệ." });
  }
  if (followUp && Number.isNaN(Date.parse(followUp))) {
    return res.status(400).json({ success: false, error: "Thời gian nhắc việc không hợp lệ." });
  }

  const now = new Date().toISOString();
  const normalizedFollowUp = followUp ? new Date(followUp).toISOString() : null;
  const id = randomUUID();
  try {
    db.prepare(`
      INSERT INTO crm_leads
        (id, name, organization, phone, email, source, service_interest, notes, stage, owner_id,
         next_follow_up_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)
    `).run(
      id,
      name,
      organization || "",
      phone || "",
      email || "",
      source || "",
      serviceInterest || "",
      notes || "",
      Number(req.user.id),
      normalizedFollowUp,
      now,
      now,
    );
    return res.status(201).json({ success: true, id });
  } catch (error) {
    console.error("[CRM] Failed to create lead:", error);
    return res.status(500).json({ success: false, error: "Không thể tạo lead." });
  }
});

router.get("/crm/leads/:id", requireCrmAuth, (req: any, res: any) => {
  try {
    const lead = getLeadForUser(req, res, req.params.id);
    if (!lead) return;
    const details = db.prepare("SELECT * FROM crm_leads WHERE id = ?").get(req.params.id);
    const activities = db.prepare(`
      SELECT a.id, a.type, a.title, a.content, a.occurred_at, a.created_by, a.created_at,
             u.name AS created_by_name
      FROM crm_activities a
      LEFT JOIN users u ON u.id = a.created_by
      WHERE a.lead_id = ?
      ORDER BY a.occurred_at DESC, a.created_at DESC
      LIMIT 100
    `).all(req.params.id);
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: { ...((details as Record<string, unknown> | undefined) ?? {}), activities } });
  } catch (error) {
    console.error("[CRM] Failed to read lead:", error);
    return res.status(500).json({ success: false, error: "Không thể tải lead." });
  }
});

router.patch("/crm/leads/:id", requireCrmAuth, (req: any, res: any) => {
  try {
    const lead = getLeadForUser(req, res, req.params.id);
    if (!lead) return;
    if (lead.converted_entity_type) {
      return res.status(409).json({ success: false, error: "Lead đã được liên kết với hồ sơ/khách hàng." });
    }

    const allowedFields: Record<string, [string, number]> = {
      name: ["name", 160],
      organization: ["organization", 160],
      phone: ["phone", 50],
      email: ["email", 254],
      source: ["source", 100],
      service_interest: ["service_interest", 160],
      notes: ["notes", 4000],
      next_follow_up_at: ["next_follow_up_at", 40],
    };
    const updates: Array<[string, string | null]> = [];
    for (const [input, [column, limit]] of Object.entries(allowedFields)) {
      const value = readOptionalText(req.body?.[input], limit);
      if (value === null) return res.status(400).json({ success: false, error: `Trường ${input} không hợp lệ.` });
      if (value !== undefined) updates.push([column, input === "next_follow_up_at" && !value ? null : value]);
    }
    if (req.body?.stage !== undefined) {
      if (typeof req.body.stage !== "string" || !stages.has(req.body.stage)) {
        return res.status(400).json({ success: false, error: "Trạng thái lead không hợp lệ." });
      }
      updates.push(["stage", req.body.stage]);
    }
    const followUp = updates.find(([column]) => column === "next_follow_up_at")?.[1];
    if (followUp && Number.isNaN(Date.parse(followUp))) {
      return res.status(400).json({ success: false, error: "Thời gian nhắc việc không hợp lệ." });
    }
    if (!updates.length) return res.status(400).json({ success: false, error: "Không có thông tin để cập nhật." });

    const setClause = updates.map(([column]) => `${column} = ?`).join(", ");
    const values = updates.map(([column, value]) =>
      column === "next_follow_up_at" && value ? new Date(value).toISOString() : value
    );
    db.prepare(`UPDATE crm_leads SET ${setClause}, updated_at = ? WHERE id = ?`).run(...values, new Date().toISOString(), req.params.id);
    return res.json({ success: true });
  } catch (error) {
    console.error("[CRM] Failed to update lead:", error);
    return res.status(500).json({ success: false, error: "Không thể cập nhật lead." });
  }
});

router.post("/crm/leads/:id/activities", requireCrmAuth, (req: any, res: any) => {
  const type = req.body?.type;
  const title = readOptionalText(req.body?.title, 160);
  const content = readOptionalText(req.body?.content, 4000);
  const occurredAt = readOptionalText(req.body?.occurred_at, 40);
  const nextFollowUpAt = readOptionalText(req.body?.next_follow_up_at, 40);
  if (typeof type !== "string" || !activityTypes.has(type) || title === null || !title ||
      content === null || occurredAt === null || nextFollowUpAt === null ||
      (occurredAt && Number.isNaN(Date.parse(occurredAt))) ||
      (nextFollowUpAt && Number.isNaN(Date.parse(nextFollowUpAt))) ||
      (type === "follow_up" && !nextFollowUpAt)) {
    return res.status(400).json({ success: false, error: "Hoạt động CRM không hợp lệ." });
  }

  try {
    const lead = getLeadForUser(req, res, req.params.id);
    if (!lead) return;
    const now = new Date().toISOString();
    const id = randomUUID();
    const activityDate = occurredAt ? new Date(occurredAt).toISOString() : now;
    db.prepare(`
      INSERT INTO crm_activities (id, lead_id, type, title, content, occurred_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, lead.id, type, title, content, activityDate, Number(req.user.id), now);

    if (type === "follow_up") {
      db.prepare("UPDATE crm_leads SET next_follow_up_at = ?, updated_at = ? WHERE id = ?")
        .run(new Date(nextFollowUpAt as string).toISOString(), now, lead.id);
    }
    return res.status(201).json({ success: true, id });
  } catch (error) {
    console.error("[CRM] Failed to create activity:", error);
    return res.status(500).json({ success: false, error: "Không thể ghi nhận hoạt động." });
  }
});

router.post("/crm/leads/:id/convert", requireCrmAuth, (req: any, res: any) => {
  try {
    if (!canViewAll(req)) {
      return res.status(403).json({ success: false, error: "Cần quyền xem toàn bộ hồ sơ để liên kết CRM." });
    }
    const entityType = req.body?.entity_type;
    const entityId = typeof req.body?.entity_id === "string" ? req.body.entity_id.trim() : "";
    if (!["client", "case"].includes(entityType) || !entityId || entityId.length > 100) {
      return res.status(400).json({ success: false, error: "Thông tin liên kết khách hàng/hồ sơ không hợp lệ." });
    }

    const lead = getLeadForUser(req, res, req.params.id);
    if (!lead) return;
    if (lead.converted_entity_type) {
      return res.status(409).json({ success: false, error: "Lead đã được liên kết trước đó." });
    }
    const entity = entityType === "client"
      ? db.prepare("SELECT id FROM users WHERE CAST(id AS TEXT) = ? AND (role = 'client' OR UPPER(COALESCE(account_type, '')) = 'CUSTOMER')").get(entityId)
      : db.prepare("SELECT id FROM erp_records WHERE id = ?").get(entityId);
    if (!entity) return res.status(404).json({ success: false, error: "Không tìm thấy khách hàng/hồ sơ." });

    const result = db.prepare(`
      UPDATE crm_leads
      SET converted_entity_type = ?, converted_entity_id = ?, stage = 'won', updated_at = ?
      WHERE id = ? AND converted_entity_type IS NULL
    `).run(entityType, entityId, new Date().toISOString(), req.params.id);
    if (result.changes !== 1) {
      return res.status(409).json({ success: false, error: "Lead đã được liên kết trước đó." });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error("[CRM] Failed to convert lead:", error);
    return res.status(500).json({ success: false, error: "Không thể liên kết lead." });
  }
});

export default router;
