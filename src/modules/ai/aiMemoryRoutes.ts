import { Router } from "express";
import db from "../../db/database";
import { requireRoles } from "../../middleware/auth";
import { AgentMemoryService } from "../../application/agentMemory/AgentMemoryService";

export const aiMemoryRoutes = Router();

aiMemoryRoutes.get("/memory", requireRoles("admin", "director"), async (req, res) => {
  try {
    const { query, type, category, entity_id, status = "active", limit = "50" } = req.query as any;
    let sql = "SELECT * FROM ai_agent_memories WHERE 1=1";
    const params: any[] = [];
    if (status && status !== "all") { sql += " AND status = ?"; params.push(status); }
    if (type && type !== "all") { sql += " AND memory_type = ?"; params.push(type); }
    if (category && category !== "all") { sql += " AND category = ?"; params.push(category); }
    if (entity_id) { sql += " AND entity_id = ?"; params.push(entity_id); }
    if (query && query.trim()) {
      sql += " AND (title LIKE ? OR content LIKE ? OR summary LIKE ? OR tags LIKE ?)";
      const term = `%${query.trim()}%`;
      params.push(term, term, term, term);
    }
    sql += " ORDER BY importance_score DESC, id DESC LIMIT ?";
    params.push(parseInt(limit, 10) || 50);
    const rows = db.prepare(sql).all(...params) as any[];
    res.json({ success: true, count: rows.length, memories: rows.map((row) => ({
      ...row,
      tags: JSON.parse(row.tags || "[]"),
      metadata: JSON.parse(row.metadata || "{}"),
    })) });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Failed to fetch memories." });
  }
});

aiMemoryRoutes.post("/memory", requireRoles("admin", "director"), async (req, res) => {
  try {
    const { title, content, memory_type, category, entity_type, entity_id, importance_score, tags, summary } = req.body;
    if (!title || !content) return res.status(400).json({ success: false, error: "Tiêu đề và nội dung ký ức là bắt buộc." });
    const sessionUser = (req as any).session?.user?.email || "system";
    return res.json(AgentMemoryService.storeMemory({
      user_email: sessionUser,
      title,
      content,
      summary: summary || title,
      memory_type: memory_type || "semantic",
      category: category || "general",
      entity_type: entity_type || "SYSTEM",
      entity_id: entity_id || null,
      importance_score: importance_score !== undefined ? parseFloat(importance_score) : undefined,
      tags: Array.isArray(tags) ? tags : [],
    }));
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to add memory." });
  }
});

aiMemoryRoutes.put("/memory/:id", requireRoles("admin", "director"), async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, summary, memory_type, category, importance_score, status, tags } = req.body;
    const existing = db.prepare("SELECT * FROM ai_agent_memories WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ success: false, error: "Ký ức không tồn tại." });
    db.prepare(`UPDATE ai_agent_memories SET title = ?, content = ?, summary = ?, memory_type = ?, category = ?, importance_score = ?, status = ?, tags = ?, updated_at = ? WHERE id = ?`).run(
      title !== undefined ? title : existing.title,
      content !== undefined ? content : existing.content,
      summary !== undefined ? summary : existing.summary,
      memory_type !== undefined ? memory_type : existing.memory_type,
      category !== undefined ? category : existing.category,
      importance_score !== undefined ? parseFloat(importance_score) : existing.importance_score,
      status !== undefined ? status : existing.status,
      tags !== undefined ? JSON.stringify(tags) : existing.tags,
      new Date().toISOString(),
      id,
    );
    return res.json({ success: true, message: "Đã cập nhật ký ức thành công." });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to update memory." });
  }
});

aiMemoryRoutes.delete("/memory/:id", requireRoles("admin", "director"), async (req, res) => {
  try {
    const { permanent } = req.query;
    if (permanent === "true") db.prepare("DELETE FROM ai_agent_memories WHERE id = ?").run(req.params.id);
    else db.prepare("UPDATE ai_agent_memories SET status = 'archived', updated_at = ? WHERE id = ?").run(new Date().toISOString(), req.params.id);
    return res.json({ success: true, message: permanent === "true" ? "Đã xóa vĩnh viễn ký ức." : "Đã chuyển ký ức vào kho lưu trữ (Archive)." });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to delete memory." });
  }
});

aiMemoryRoutes.post("/memory/consolidate", requireRoles("admin", "director"), async (_req, res) => {
  try { return res.json({ success: true, ...AgentMemoryService.consolidateMemories() }); }
  catch (error: any) { return res.status(500).json({ success: false, error: error.message || "Consolidation failed." }); }
});

aiMemoryRoutes.get("/memory/stats", requireRoles("admin", "director"), async (_req, res) => {
  try { return res.json({ success: true, stats: AgentMemoryService.getStats() }); }
  catch (error: any) { return res.status(500).json({ success: false, error: error.message }); }
});

aiMemoryRoutes.post("/memory/recall-test", requireRoles("admin", "director"), async (req, res) => {
  try {
    const { query, user_email, limit = 5 } = req.body;
    if (!query) return res.status(400).json({ error: "Query is required" });
    const recalled = AgentMemoryService.recallMemories({ query, user_email: user_email || "system", limit: parseInt(limit, 10) || 5 });
    return res.json({ success: true, query, count: recalled.length, results: recalled });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});
