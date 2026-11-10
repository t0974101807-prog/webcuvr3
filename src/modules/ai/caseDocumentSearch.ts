import type Database from "better-sqlite3";

export interface CaseDocumentSource {
  caseId: string;
  fileId: string;
  filename: string;
  excerpt: string;
  sourceType?: "uploaded_file" | "registered_document";
}

interface SearchRow extends CaseDocumentSource {
  content: string;
}

export function searchCaseDocuments(
  db: Database.Database,
  query: string,
  canAccessCase: (caseId: string) => boolean,
  limit = 5,
  selectedCaseId?: string,
): CaseDocumentSource[] {
  const terms = [...new Set((query.match(/[\p{L}\p{N}]+/gu) || []).filter(term => term.length > 1))].slice(0, 12);
  if (terms.length === 0) return [];

  const matchQuery = terms.map(term => `"${term.replace(/"/g, '""')}"`).join(" OR ");
  const maximumResults = Math.max(1, Math.min(limit, 10));
  const results: CaseDocumentSource[] = [];
  const registryTable = db.prepare(`
    SELECT 1 AS present
    FROM sqlite_master
    WHERE type = 'table' AND name = 'document_registry'
  `).get();
  if (registryTable) {
    const registryTerms = terms.map(term => `%${term.replace(/[\\%_]/g, "\\$&")}%`);
    const matchingRegistryDocuments = db.prepare(`
      SELECT id, case_id AS caseId, registration_number AS registrationNumber,
             title, content
      FROM document_registry
      WHERE status IN ('REGISTERED', 'ISSUED')
        AND case_id IS NOT NULL
        AND (? IS NULL OR case_id = ?)
        AND (${terms.map(() => "lower(title || ' ' || content) LIKE ? ESCAPE '\\'").join(" OR ")})
      ORDER BY COALESCE(registered_at, created_at) DESC
      LIMIT 100
    `).all(selectedCaseId ?? null, selectedCaseId ?? null, ...registryTerms) as Array<{
      id: string;
      caseId: string;
      registrationNumber: string | null;
      title: string;
      content: string;
    }>;

    for (const document of matchingRegistryDocuments) {
      if (!document.caseId || !canAccessCase(String(document.caseId))) continue;
      const sourceText = `${document.title}\n${document.content || ""}`.trim();
      const lowerText = sourceText.toLocaleLowerCase();
      const firstMatch = terms
        .map(term => lowerText.indexOf(term.toLocaleLowerCase()))
        .filter(index => index >= 0)
        .sort((left, right) => left - right)[0] ?? 0;
      const excerptStart = Math.max(0, firstMatch - 300);
      results.push({
        caseId: String(document.caseId),
        fileId: String(document.id),
        filename: `${document.registrationNumber || "Văn bản đã đăng ký"} - ${document.title}`,
        excerpt: sourceText.slice(excerptStart, excerptStart + 2400),
        sourceType: "registered_document",
      });
      if (results.length >= maximumResults) return results;
    }
  }

  const rows = db.prepare(`
    SELECT
      files.case_id AS caseId,
      files.id AS fileId,
      files.filename AS filename,
      case_text.content AS content,
      snippet(case_text_fts, 0, '', '', ' … ', 40) AS excerpt
    FROM case_text_fts
    JOIN case_text ON case_text.rowid = case_text_fts.rowid
    JOIN files ON files.id = case_text.file_id
    WHERE case_text_fts MATCH ?
      AND (files.is_deleted = 0 OR files.is_deleted IS NULL)
      AND (? IS NULL OR files.case_id = ?)
    ORDER BY bm25(case_text_fts)
    LIMIT 250
  `).all(matchQuery, selectedCaseId ?? null, selectedCaseId ?? null) as SearchRow[];

  for (const row of rows) {
    if (!row.caseId || !canAccessCase(String(row.caseId))) continue;
    if (results.some(result => result.sourceType === "uploaded_file" && result.fileId === String(row.fileId))) continue;
    results.push({
      caseId: String(row.caseId),
      fileId: String(row.fileId),
      filename: String(row.filename || "Tài liệu không tên"),
      excerpt: String(row.excerpt || row.content || "").slice(0, 2400),
    });
    if (results.length >= maximumResults) break;
  }
  return results;
}
