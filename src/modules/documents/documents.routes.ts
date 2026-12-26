import { Router } from "express";
import { auth, checkResourceAccess, getAccountType, requirePermission, requireResourceAccess } from "../../middleware/auth";
import { generateConfiguredAiContent } from "../ai/ai.routes";
import { mapRoleToDb } from "../../utils/role";
import { upload } from "../../middleware/upload";
import db from "../../db/database";
import { v4 as uuidv4 } from "uuid";
import { getCloudflareR2Key } from "../../services/cloudflareR2";
import { saveFileToNAS, extractTextFromFile, readStoredFileBuffer } from "../../utils/file";
import { TrashService } from "../../services/trash.service";
import fs from "fs";
import path from "path";

const router = Router();

router.get("/signed-documents", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const isExternal = getAccountType(user) !== "INTERNAL";
    const requestedClientId = String(req.query.clientId || "");
    const ownClientId = String(user?.username || `client_${user?.id || ""}`);
    const clientId = isExternal ? ownClientId : requestedClientId;

    if (!isExternal) {
      const role = mapRoleToDb(user?.role);
      const permission = db.prepare("SELECT manageLegalDocs FROM role_permissions WHERE role = ?").get(role) as { manageLegalDocs?: number } | undefined;
      if (!permission?.manageLegalDocs && role !== "admin") {
        return res.status(403).json({ error: "document management permission required" });
      }
    }

    if (!clientId) return res.json([]);

    const rows = db.prepare(`
      SELECT id, client_id as clientId, client_name as clientName,
             template_id as templateId, document_title as documentTitle,
             document_code as documentCode, signed_url as signedUrl,
             signed_at as signedAt, ink_color as inkColor, method
      FROM signed_documents
      WHERE client_id = ?
      ORDER BY signed_at DESC
    `).all(clientId);

    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to load signed documents" });
  }
});

router.post("/signed-documents", auth, (_req: any, res: any) => {
  res.status(503).json({
    error: "Digital signature verification is not configured; signed documents cannot be created.",
  });
});


router.post("/upload", auth, upload.any(), async (req: any, res: any) => {
  const caseId = req.body.caseId;
  const file = req.files && req.files.length > 0 ? req.files[0] : req.file;
  
  if (!file) return res.status(400).json({ error: "Missing file" });

  if (caseId) {
    if (!checkResourceAccess(req.user || req.session?.user, "record", String(caseId))) {
      return res.status(403).json({ error: "Bạn không có quyền tải tài liệu vào hồ sơ này." });
    }
    // Law Firm Case File Upload Logic
    const savedFile = await saveFileToNAS(file, caseId);
    const id = uuidv4();
    db.prepare(`INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?,?,?,?,0)`).run(id, caseId, savedFile.filename, savedFile.path);
    const text = await extractTextFromFile(savedFile.path);
    db.prepare(`INSERT INTO case_text VALUES (?,?)`).run(id, text);
  
    return res.json({ success: true, fileId: id, fileUrl: `/api/files/download/${id}` });
  } else {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ error: "Chỉ tài khoản nội bộ được tải tệp hệ thống." });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role);
    const permission = db.prepare("SELECT manageWeb FROM role_permissions WHERE role = ?").get(role) as any;
    if (!permission?.manageWeb && role !== "admin") {
      return res.status(403).json({ error: "Bạn không có quyền tải tệp hệ thống." });
    }
    // Generic CMS/Image Upload Logic
    const uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    
    // Create unique filename from either multer's random or originalname
    const safeName = file.originalname ? file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_') : 'upload.bin';
    const filename = `${Date.now()}_${safeName}`;
    const fullPath = path.join(uploadDir, filename);
    
    fs.writeFileSync(fullPath, file.buffer);
    
    // Return both so AdminDashboard and Services get what they expect
    return res.json({ 
      success: true, 
      imageUrl: `/uploads/${filename}`, 
      fileUrl: `/uploads/${filename}` 
    });
  }
});

router.get("/files/:caseId", auth, requireResourceAccess("record", "caseId"), (req: any, res: any) => {
  const files = db.prepare(`SELECT id, filename FROM files WHERE case_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`).all(req.params.caseId);
  res.json(files);
});

router.delete("/files/:id", auth, requirePermission("manageLegalDocs"), async (req: any, res: any) => {
  try {
    const fileId = req.params.id;
    const fileRow = db.prepare(`SELECT * FROM files WHERE id = ?`).get(fileId) as any;
    if (!fileRow) {
      return res.status(404).json({ error: "File not found" });
    }

    const performedBy = req.user?.username || req.user?.email || "system";
    const now = new Date().toISOString();
    const reason = req.body.reason || "Xóa tệp tin";

    // Update files table to mark as deleted
    db.prepare(`
      UPDATE files 
      SET is_deleted = 1, deleted_at = ?, deleted_by = ?, delete_reason = ? 
      WHERE id = ?
    `).run(now, performedBy, reason, fileId);

    // Prepare JSON data for recycle_bin
    const fileData = {
      id: fileRow.id,
      case_id: fileRow.case_id,
      filename: fileRow.filename,
      path: fileRow.path,
      is_deleted: 1,
      deletedAt: now,
      deletedBy: performedBy,
      deleteReason: reason
    };

    // Store in recycle_bin table
    db.prepare(`
      INSERT OR REPLACE INTO recycle_bin (id, original_table, data, deleted_at, deleted_by, reason, previous_status)
      VALUES (?, 'files', ?, ?, ?, ?, 'ACTIVE')
    `).run(fileId, JSON.stringify(fileData), now, performedBy, reason);

    // Log audit
    try {
      TrashService.logAudit({
        action: "DELETE_FILE",
        entityType: "files",
        entityId: fileId,
        performedBy: performedBy,
        performedAt: now,
        reason: reason,
        result: "SUCCESS",
        details: fileData
      });
    } catch (auditErr) {
      console.error("Failed to log audit for file deletion:", auditErr);
    }

    res.json({ success: true, message: "File soft-deleted successfully" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/files/download/:id", auth, async (req: any, res: any) => {
  try {
    const fileRow = db.prepare(`
      SELECT * FROM files
      WHERE id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
    `).get(req.params.id) as any;
    if (!fileRow) {
      return res.status(404).json({ error: "File not found" });
    }
    const user = req.user || req.session?.user;
    if (!checkResourceAccess(user, "record", String(fileRow.case_id || ""))) {
      return res.status(403).json({ error: "permission denied for resource: record/" + fileRow.case_id, success: false });
    }
    const r2Key = getCloudflareR2Key(String(fileRow.path || ""));
    if (!r2Key && (!fileRow.path || !fs.existsSync(fileRow.path))) {
      return res.status(404).json({ error: "File not found" });
    }
    const ext = path.extname(fileRow.filename).toLowerCase();
    let contentType = "application/octet-stream";
    if (ext === ".pdf") contentType = "application/pdf";
    else if (ext === ".docx") contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    else if (ext === ".doc") contentType = "application/msword";
    else if (ext === ".xlsx") contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    else if (ext === ".xls") contentType = "application/vnd.ms-excel";
    else if (ext === ".txt") contentType = "text/plain; charset=utf-8";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
    
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(fileRow.filename)}`);
    if (r2Key) {
      return res.send(await readStoredFileBuffer(fileRow.path));
    }
    return fs.createReadStream(fileRow.path).pipe(res);
  } catch (err: any) {
    console.error("[Documents] Failed to read authorized case file:", err);
    res.status(500).json({ error: "Failed to read file" });
  }
});

router.get("/files/text/:id", auth, (req: any, res: any) => {
  try {
    const row = db.prepare(`
      SELECT ct.content, f.case_id
      FROM case_text ct
      JOIN files f ON f.id = ct.file_id
      WHERE ct.file_id = ? AND (f.is_deleted = 0 OR f.is_deleted IS NULL)
    `).get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: "File not found" });
    req.params.caseId = row.case_id;
    return requireResourceAccess("record", "caseId")(req, res, () => {
    res.json({ text: row ? row.content : "" });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/documents/ai/ask", auth, async (req: any, res: any) => {
  try {
    const { caseId, question } = req.body;
    if (!caseId || !checkResourceAccess(req.user || req.session?.user, "record", String(caseId))) {
      return res.status(403).json({ error: "Bạn không có quyền truy cập hồ sơ này." });
    }
    const rows: any[] = db.prepare(`
      SELECT content FROM case_text
      JOIN files ON case_text.file_id = files.id
      WHERE files.case_id = ? AND (files.is_deleted = 0 OR files.is_deleted IS NULL)
    `).all(caseId);

    let context = "";
    rows.forEach(r => context += (r.content || "") + "\n");

    const response = await generateConfiguredAiContent(
      `Bối cảnh hồ sơ vụ án:\n${context.slice(0, 10000)}\n\nCâu hỏi: ${question}\nTrả lời chính xác, ngắn gọn bằng tiếng Việt.`,
      { systemInstruction: "Bạn là trợ lý pháp lý. Chỉ sử dụng nội dung hồ sơ được cung cấp để trả lời." },
    );

    res.json({ answer: response.text });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Lỗi khi xử lý bằng AI." });
  }
});

router.post("/ai/summary", auth, async (req: any, res: any) => {
  try {
    const { caseId } = req.body;
    if (
      (typeof caseId !== "string" && typeof caseId !== "number")
      || !String(caseId).trim()
      || String(caseId).length > 128
    ) {
      return res.status(422).json({ error: "Mã hồ sơ không hợp lệ." });
    }
    if (!checkResourceAccess(req.user || req.session?.user, "record", String(caseId).trim())) {
      return res.status(403).json({ error: "Bạn không có quyền truy cập hồ sơ này." });
    }

    const rows: any[] = db.prepare(`
      SELECT content FROM case_text
      JOIN files ON case_text.file_id = files.id
      WHERE files.case_id = ? AND (files.is_deleted = 0 OR files.is_deleted IS NULL)
    `).all(String(caseId).trim());

    if (rows.length === 0) {
      return res.status(404).json({ error: "Hồ sơ chưa có tài liệu được trích xuất để tóm tắt." });
    }

    let context = "";
    rows.forEach(r => context += (r.content || "") + "\n");

    const response = await generateConfiguredAiContent(
      `Tóm tắt chi tiết các điểm mấu chốt của hồ sơ vụ án sau đây bằng tiếng Việt:\n\n${context.slice(0, 15000)}`,
      { systemInstruction: "Bạn là trợ lý pháp lý. Hãy tóm tắt chính xác, khách quan và không thêm dữ kiện ngoài hồ sơ." },
    );

    res.json({ summary: response.text });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Lỗi tóm tắt bằng AI." });
  }
});

router.post("/scan-file", auth, upload.any(), async (req: any, res: any) => {
  try {
    const file = req.files && req.files.length > 0 ? req.files[0] : req.file;
    if (!file) return res.status(400).json({ error: "Missing file" });

    // Save temporary file
    const uploadDir = process.env.NODE_ENV === "production" ? path.join("/tmp", "uploads") : path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    const safeName = file.originalname ? file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_') : 'upload.bin';
    const filename = `${Date.now()}_${safeName}`;
    const fullPath = path.join(uploadDir, filename);
    fs.writeFileSync(fullPath, file.buffer);

    // Extract text
    const text = await extractTextFromFile(fullPath);

    // Delete temporary file
    try {
      fs.unlinkSync(fullPath);
    } catch (err) {
      console.error("Error deleting temp file:", err);
    }

    res.json({ success: true, text, filename: file.originalname });
  } catch (e: any) {
    res.status(500).json({ error: e.message || "Server error while scanning file" });
  }
});

export default router;
