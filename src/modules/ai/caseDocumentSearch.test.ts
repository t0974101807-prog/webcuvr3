import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { searchCaseDocuments } from "./caseDocumentSearch";

function createSearchDatabase() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE files (id TEXT, case_id TEXT, filename TEXT, is_deleted INTEGER);
    CREATE TABLE case_text (file_id TEXT, content TEXT);
    CREATE TABLE document_registry (
      id TEXT, case_id TEXT, registration_number TEXT, title TEXT,
      content TEXT, status TEXT, registered_at TEXT, created_at TEXT
    );
    CREATE VIRTUAL TABLE case_text_fts USING fts5(content, content='case_text', content_rowid='rowid');
    CREATE TRIGGER case_text_ai AFTER INSERT ON case_text BEGIN
      INSERT INTO case_text_fts(rowid, content) VALUES (new.rowid, new.content);
    END;
    INSERT INTO files VALUES ('file-visible', 'case-visible', 'hop-dong.pdf', 0);
    INSERT INTO case_text(file_id, content)
      VALUES ('file-visible', 'Hợp đồng dịch vụ tư vấn pháp lý và điều khoản thanh toán.');
    INSERT INTO files VALUES ('file-private', 'case-private', 'bi-mat.pdf', 0);
    INSERT INTO case_text(file_id, content)
      VALUES ('file-private', 'Hợp đồng bí mật về tranh chấp đất đai.');
    INSERT INTO files VALUES ('file-deleted', 'case-visible', 'deleted.pdf', 1);
    INSERT INTO case_text(file_id, content)
      VALUES ('file-deleted', 'Hợp đồng dịch vụ đã xóa.');
  `);
  return db;
}

test("searchCaseDocuments returns relevant, permission-filtered sources without deleted files", () => {
  const db = createSearchDatabase();
  try {
    const results = searchCaseDocuments(db, "hợp đồng dịch vụ", (caseId) => caseId === "case-visible");

    assert.equal(results.length, 1);
    assert.deepEqual(results[0], {
      caseId: "case-visible",
      fileId: "file-visible",
      filename: "hop-dong.pdf",
      excerpt: "Hợp đồng dịch vụ tư vấn pháp lý và điều khoản thanh toán.",
    });
  } finally {
    db.close();
  }
});

test("searchCaseDocuments returns no excerpts when the user cannot access matching cases", () => {
  const db = createSearchDatabase();
  try {
    const results = searchCaseDocuments(db, "hợp đồng bí mật", () => false);

    assert.deepEqual(results, []);
  } finally {
    db.close();
  }
});

test("searchCaseDocuments safely ignores queries without searchable terms", () => {
  const db = createSearchDatabase();
  try {
    const results = searchCaseDocuments(db, "!!!", () => true);

    assert.deepEqual(results, []);
  } finally {
    db.close();
  }
});

test("searchCaseDocuments restricts selected-case requests to that case after access checks", () => {
  const db = createSearchDatabase();
  const accessChecks: string[] = [];
  try {
    const results = searchCaseDocuments(
      db,
      "hợp đồng",
      caseId => {
        accessChecks.push(caseId);
        return true;
      },
      5,
      "case-visible",
    );

    assert.deepEqual(results.map(result => result.caseId), ["case-visible"]);
    assert.deepEqual(accessChecks, ["case-visible"]);
  } finally {
    db.close();
  }
});

test("searchCaseDocuments excludes selected cases the caller cannot access", () => {
  const db = createSearchDatabase();
  try {
    const results = searchCaseDocuments(db, "hợp đồng", () => false, 5, "case-visible");

    assert.deepEqual(results, []);
  } finally {
    db.close();
  }
});

test("searchCaseDocuments includes registered source documents and excludes drafts or inaccessible cases", () => {
  const db = createSearchDatabase();
  db.exec(`
    INSERT INTO document_registry VALUES
      ('registered-visible', 'case-visible', '0001/2026/BB-ADL', 'Trích yếu tranh chấp đất',
       'Nội dung gốc về ranh giới thửa đất.', 'REGISTERED', '2026-01-02', '2026-01-02'),
      ('registered-private', 'case-private', '0002/2026/BB-ADL', 'Trích yếu bí mật',
       'Nội dung riêng.', 'ISSUED', '2026-01-03', '2026-01-03'),
      ('draft-visible', 'case-visible', NULL, 'Tranh chấp đất bản nháp',
       'Nội dung chưa đăng ký.', 'DRAFT', NULL, '2026-01-04');
  `);
  try {
    const results = searchCaseDocuments(db, "tranh chấp đất", caseId => caseId === "case-visible");
    assert.equal(results.length, 1);
    assert.equal(results[0].fileId, "registered-visible");
    assert.equal(results[0].sourceType, "registered_document");
    assert.match(results[0].excerpt, /Nội dung gốc/);
  } finally {
    db.close();
  }
});

test("searchCaseDocuments preserves existing uploaded-file result shape", () => {
  const db = createSearchDatabase();
  try {
    const results = searchCaseDocuments(db, "hợp đồng dịch vụ", caseId => caseId === "case-visible");

    assert.deepEqual(results, [{
      caseId: "case-visible",
      fileId: "file-visible",
      filename: "hop-dong.pdf",
      excerpt: "Hợp đồng dịch vụ tư vấn pháp lý và điều khoản thanh toán.",
    }]);
  } finally {
    db.close();
  }
});
