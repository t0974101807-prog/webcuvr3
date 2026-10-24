import Database from "better-sqlite3";
import { DOCUMENT_REGISTRY_TYPE_SEEDS } from "./documentRegistryDomain";

export function initializeDocumentRegistrySchema(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS document_registry_types (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      type_group TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
      code_approved_by TEXT,
      code_approved_at TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_number_counters (
      numbering_year INTEGER PRIMARY KEY,
      last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_registry (
      id TEXT PRIMARY KEY,
      registration_number TEXT UNIQUE,
      sequence_number INTEGER,
      numbering_year INTEGER,
      type_id TEXT NOT NULL REFERENCES document_registry_types(id),
      type_code_snapshot TEXT,
      document_date TEXT NOT NULL,
      registered_at TEXT,
      registered_by_id INTEGER REFERENCES users(id),
      title TEXT NOT NULL,
      case_id TEXT,
      customer_name TEXT NOT NULL DEFAULT '',
      branch TEXT NOT NULL DEFAULT '',
      drafter_id INTEGER NOT NULL REFERENCES users(id),
      responsible_user_id INTEGER REFERENCES users(id),
      signer_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('DRAFT', 'REGISTERED', 'ISSUED', 'CANCELLED')),
      attachment_ids TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      font_size INTEGER NOT NULL DEFAULT 12,
      page_size TEXT NOT NULL DEFAULT 'A4',
      page_orientation TEXT NOT NULL DEFAULT 'portrait',
      page_margin_mm INTEGER NOT NULL DEFAULT 25,
      source_docx BLOB,
      source_docx_name TEXT,
      source_docx_sha256 TEXT,
      cancellation_reason TEXT,
      cancelled_by_id INTEGER REFERENCES users(id),
      cancelled_at TEXT,
      created_by_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_by_id INTEGER NOT NULL REFERENCES users(id),
      updated_at TEXT NOT NULL,
      CHECK (
        (status = 'DRAFT' AND registration_number IS NULL AND sequence_number IS NULL AND numbering_year IS NULL)
        OR
        (status <> 'DRAFT' AND registration_number IS NOT NULL AND sequence_number IS NOT NULL AND numbering_year IS NOT NULL)
      )
    );

    CREATE TABLE IF NOT EXISTS document_registry_edit_requests (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES document_registry(id),
      requester_id INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,
      requested_fields TEXT NOT NULL,
      proposed_values TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CONSUMED', 'EXPIRED')),
      reviewer_id INTEGER REFERENCES users(id),
      review_reason TEXT NOT NULL DEFAULT '',
      approved_fields TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      reviewed_at TEXT,
      expires_at TEXT,
      consumed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS document_registry_docx_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES document_registry(id),
      file_bytes BLOB NOT NULL,
      file_name TEXT NOT NULL,
      file_sha256 TEXT NOT NULL,
      comparison_coverage REAL NOT NULL CHECK (comparison_coverage >= 0 AND comparison_coverage <= 1),
      compared_keywords TEXT NOT NULL,
      missing_keywords TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('MATCHED', 'PENDING_QC', 'QC_APPROVED', 'QC_REJECTED')),
      uploaded_by_id INTEGER NOT NULL REFERENCES users(id),
      uploaded_at TEXT NOT NULL,
      reviewer_id INTEGER REFERENCES users(id),
      reviewed_at TEXT,
      review_reason TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_document_registry_year ON document_registry(numbering_year, sequence_number);
    CREATE INDEX IF NOT EXISTS idx_document_registry_case ON document_registry(case_id, registered_at DESC);
    CREATE INDEX IF NOT EXISTS idx_document_registry_owner ON document_registry(created_by_id, responsible_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_document_registry_status ON document_registry(status, registered_at DESC);
    CREATE INDEX IF NOT EXISTS idx_document_registry_edit_status ON document_registry_edit_requests(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_document_registry_docx_versions ON document_registry_docx_versions(document_id, uploaded_at DESC);
    CREATE INDEX IF NOT EXISTS idx_document_registry_docx_pending ON document_registry_docx_versions(status, uploaded_at DESC);
  `);

  const documentColumns = database.prepare("PRAGMA table_info(document_registry)").all() as Array<{ name: string }>;
  if (!documentColumns.some(column => column.name === "content")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN content TEXT NOT NULL DEFAULT ''");
  }
  if (!documentColumns.some(column => column.name === "font_size")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN font_size INTEGER NOT NULL DEFAULT 12");
  }
  if (!documentColumns.some(column => column.name === "page_size")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN page_size TEXT NOT NULL DEFAULT 'A4'");
  }
  if (!documentColumns.some(column => column.name === "page_orientation")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN page_orientation TEXT NOT NULL DEFAULT 'portrait'");
  }
  if (!documentColumns.some(column => column.name === "page_margin_mm")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN page_margin_mm INTEGER NOT NULL DEFAULT 25");
  }
  if (!documentColumns.some(column => column.name === "source_docx")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN source_docx BLOB");
  }
  if (!documentColumns.some(column => column.name === "source_docx_name")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN source_docx_name TEXT");
  }
  if (!documentColumns.some(column => column.name === "source_docx_sha256")) {
    database.exec("ALTER TABLE document_registry ADD COLUMN source_docx_sha256 TEXT");
  }

  const now = new Date().toISOString();
  const insertType = database.prepare(`
    INSERT OR IGNORE INTO document_registry_types
      (id, name, code, type_group, description, is_active, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, '', 1, 'system', ?, ?)
  `);
  const seedActivationMigrationKey = "document_registry.seed_types_active_v1";
  const seedActivationMigration = database.prepare("SELECT value FROM settings WHERE key = ?")
    .get(seedActivationMigrationKey);
  const seedTypes = database.transaction(() => {
    for (const type of DOCUMENT_REGISTRY_TYPE_SEEDS) {
      insertType.run(type.id, type.name, type.code, type.group, now, now);
      if (!seedActivationMigration) {
        database.prepare("UPDATE document_registry_types SET is_active = 1 WHERE id = ?").run(type.id);
      }
    }
    if (!seedActivationMigration) {
      database.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(seedActivationMigrationKey, now);
    }
  });
  seedTypes();

  database.prepare(`
    INSERT OR IGNORE INTO settings (key, value)
    VALUES (?, ?)
  `).run(
    "document_registry.numbering_policy",
    JSON.stringify({
      approved: false,
      approvedBy: null,
      approvedAt: null,
      timezone: "Asia/Ho_Chi_Minh",
      sequenceScope: "company-year",
    }),
  );
}
