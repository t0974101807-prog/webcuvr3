import type Database from "better-sqlite3";

export interface CaseDocumentSource {
  caseId: string;
  fileId: string;
  filename: string;
  excerpt: string;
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

  const results: CaseDocumentSource[] = [];
  for (const row of rows) {
    if (!row.caseId || !canAccessCase(String(row.caseId))) continue;
    results.push({
      caseId: String(row.caseId),
      fileId: String(row.fileId),
      filename: String(row.filename || "Tài liệu không tên"),
      excerpt: String(row.excerpt || row.content || "").slice(0, 2400),
    });
    if (results.length >= Math.max(1, Math.min(limit, 10))) break;
  }
  return results;
}
