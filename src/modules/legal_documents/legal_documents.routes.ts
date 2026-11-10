import express from "express";
import db from "../../db/database";
import { upload } from "../../middleware/upload";
import { extractDocxText } from "../../utils/docxText";
import { auth, requirePermission } from "../../middleware/auth";
import { generateConfiguredAiContent, parseConfiguredAiJson } from "../ai/ai.routes";
import { encodeCursor, decodeCursor } from "../../utils/cursor";

const router = express.Router();

router.post("/parse-file", requirePermission("manageLegalDocs"), upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "Không tìm thấy tệp được tải lên." });
    }

    const filename = file.originalname;
    const fileExt = filename.substring(filename.lastIndexOf(".")).toLowerCase();
    
    let textContent = "";
    let isMultimodal = false;
    let mimeType = file.mimetype;

    // 1. Extract raw text if possible or mark as multimodal
    if (fileExt === ".txt") {
      textContent = file.buffer.toString("utf-8");
    } else if (fileExt === ".docx" || fileExt === ".doc") {
      try {
        textContent = await extractDocxText(file.buffer);
      } catch (err: any) {
        console.error("DOCX parsing error:", err);
        return res.status(400).json({ error: "Lỗi giải nén tệp Word: " + err.message });
      }
    } else if (fileExt === ".pdf") {
      isMultimodal = true;
      mimeType = "application/pdf";
      // Try local text extraction as fallback / cache
      try {
        const pdfParseModule = (await import("pdf-parse")) as any;
        const parsePdf = pdfParseModule.default || pdfParseModule;
        const pdfData = await parsePdf(file.buffer);
        textContent = pdfData.text;
      } catch (err) {
        console.warn("PDF text extraction failed; relying on the configured AI provider:", err);
      }
    } else if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(fileExt)) {
      isMultimodal = true;
      if (fileExt === ".jpg" || fileExt === ".jpeg") mimeType = "image/jpeg";
      else if (fileExt === ".png") mimeType = "image/png";
      else if (fileExt === ".gif") mimeType = "image/gif";
      else if (fileExt === ".webp") mimeType = "image/webp";
    } else {
      return res.status(400).json({ error: "Định dạng tệp không hỗ trợ. Vui lòng tải lên tệp .txt, .docx, .pdf hoặc tệp ảnh." });
    }

    const prompt = `Hãy đọc nội dung văn bản pháp luật sau và trích xuất thông tin thành một JSON object có đủ các trường:
title (tên chính thức), refNumber (số hiệu), type (loại văn bản), dateStr (ngày ban hành YYYY-MM-DD), effectiveDateStr (ngày hiệu lực YYYY-MM-DD hoặc chuỗi rỗng), agency (cơ quan ban hành), signer (người ký), category (lĩnh vực), status (trạng thái hiệu lực), summary (tóm tắt 3-4 câu), content (toàn bộ nội dung đã làm sạch/OCR). Trường chưa xác định phải là chuỗi rỗng.

Nội dung văn bản:
${textContent || (isMultimodal ? "Tài liệu hình ảnh hoặc PDF được đính kèm." : "")}`;
    const response = await generateConfiguredAiContent(prompt, {
      systemInstruction: "Bạn chuyên phân tích, OCR và số hóa văn bản pháp luật Việt Nam. Trích xuất chính xác, không tự suy đoán dữ kiện không có trong tài liệu.",
      jsonMode: true,
      ...(isMultimodal && (mimeType.startsWith("image/") || !textContent.trim()) ? {
        images: [{
          mimeType,
          data: file.buffer.toString("base64"),
        }],
      } : {}),
    });
    const parsedResult = parseConfiguredAiJson<Record<string, string>>(response.text);
    return res.json({ success: true, data: parsedResult });

  } catch (error: any) {
    console.error("File parse route error:", error);
    res.status(500).json({ error: error.message || "Lỗi khi xử lý tệp tin." });
  }
});

router.get("/", auth, (req, res) => {
  try {
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    let query = "SELECT * FROM legal_documents";
    const params: any = {};

    if (limit !== null) {
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.issueDate && cursor.id) {
          query += " WHERE issue_date < :cursorIssueDate OR (issue_date = :cursorIssueDate AND id < :cursorId)";
          params.cursorIssueDate = cursor.issueDate;
          params.cursorId = cursor.id;
        }
      }

      query += " ORDER BY issue_date DESC, id DESC LIMIT :limitPlusOne";
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        const lastRow = returnedRows[returnedRows.length - 1];
        nextCursor = encodeCursor({ issueDate: lastRow.issue_date, id: lastRow.id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      query += " ORDER BY issue_date DESC, id DESC";
      const docs = db.prepare(query).all(params);
      res.json(docs);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/history", requirePermission("manageLegalDocs"), (req: any, res: any) => {
  try {
    const logs = db.prepare("SELECT * FROM legal_documents_history ORDER BY id DESC LIMIT 100").all();
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/", requirePermission("manageLegalDocs"), (req: any, res: any) => {
  try {
    const { title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category } = req.body;
    const created_at = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO legal_documents (title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category, created_at);
    
    // Log to legal_documents_history
    try {
      const userVal = req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
      const timeVal = new Date().toLocaleString("vi-VN");
      db.prepare(`
        INSERT INTO legal_documents_history (action, doc_name, user, time)
        VALUES (?, ?, ?, ?)
      `).run("Thêm", title, userVal, timeVal);
    } catch (logErr) {
      console.error("Failed to log add doc history:", logErr);
    }

    res.json({ success: true, id: result.lastInsertRowid });
    try {
      const io = req.app.get("io");
      if (io) io.emit("legal_docs_updated");
    } catch (e) {}
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put("/:id", requirePermission("manageLegalDocs"), (req: any, res: any) => {
  try {
    const { title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category } = req.body;
    const { id } = req.params;
    
    db.prepare(`
      UPDATE legal_documents 
      SET title = ?, document_number = ?, issue_date = ?, effective_date = ?, agency = ?, signer = ?, content = ?, status = ?, summary = ?, category = ?
      WHERE id = ?
    `).run(title, document_number, issue_date, effective_date, agency, signer, content, status, summary, category, id);
    
    // Log to legal_documents_history
    try {
      const userVal = req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
      const timeVal = new Date().toLocaleString("vi-VN");
      db.prepare(`
        INSERT INTO legal_documents_history (action, doc_name, user, time)
        VALUES (?, ?, ?, ?)
      `).run("Chỉnh sửa", title, userVal, timeVal);
    } catch (logErr) {
      console.error("Failed to log edit doc history:", logErr);
    }

    try {
      const io = req.app.get("io");
      if (io) io.emit("legal_docs_updated");
    } catch (e) {}

    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete("/:id", requirePermission("manageLegalDocs"), (req: any, res: any) => {
  try {
    const { id } = req.params;
    
    // Get doc name for history logging before delete
    let docTitle = "Văn bản #" + id;
    try {
      const doc = db.prepare("SELECT title FROM legal_documents WHERE id = ?").get(id) as any;
      if (doc) docTitle = doc.title;
    } catch (err) {
      console.warn("Failed to find doc title for delete log:", err);
    }

    db.prepare("DELETE FROM legal_documents WHERE id = ?").run(id);

    // Log to legal_documents_history
    try {
      const userVal = req.session?.user?.name || req.session?.user?.username || "Quản trị viên";
      const timeVal = new Date().toLocaleString("vi-VN");
      db.prepare(`
        INSERT INTO legal_documents_history (action, doc_name, user, time)
        VALUES (?, ?, ?, ?)
      `).run("Xóa", docTitle, userVal, timeVal);
    } catch (logErr) {
      console.error("Failed to log delete doc history:", logErr);
    }

    try {
      const io = req.app.get("io");
      if (io) io.emit("legal_docs_updated");
    } catch (e) {}

    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
