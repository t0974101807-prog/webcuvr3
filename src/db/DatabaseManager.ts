import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const baseDir = process.env.SQLITE_DATA_DIR || (process.env.NODE_ENV === "production" ? "/tmp/data" : "data");
try {
  fs.mkdirSync(baseDir, { recursive: true });
} catch (err) {
  console.error("Failed to create data directory:", err);
}

export class DatabaseManager {
  private static connections: Map<string, Database.Database> = new Map();

  public static getDbPath(name: string): string {
    return path.join(baseDir, `${name}.db`);
  }

  public static getConnection(name: string): Database.Database {
    if (this.connections.has(name)) {
      return this.connections.get(name)!;
    }

    const dbPath = this.getDbPath(name);
    let db: Database.Database;

    try {
      db = new Database(dbPath);
      db.pragma('journal_mode = WAL');
      db.pragma('synchronous = NORMAL');
      db.pragma('busy_timeout = 5000');
    } catch (err: any) {
      console.error(`Failed to open domain database ${name} at ${dbPath}; preserving database files.`, err);
      throw err;
    }

    this.connections.set(name, db);
    this.initializeSchema(name, db);
    return db;
  }

  private static initializeSchema(name: string, db: Database.Database) {
    const tableName = `${name}_cases`;
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        id TEXT PRIMARY KEY,
        title TEXT,
        client TEXT,
        status TEXT,
        mainAssignee TEXT,
        feeAmount REAL,
        date TEXT,
        data TEXT
      );
      CREATE TABLE IF NOT EXISTS ${name}_record_documents (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        title TEXT NOT NULL,
        file_url TEXT,
        document_type TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        metadata TEXT
      );
      CREATE TABLE IF NOT EXISTS ${name}_record_events (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        event_date TEXT,
        title TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_by TEXT,
        created_at TEXT NOT NULL,
        metadata TEXT
      );
      CREATE TABLE IF NOT EXISTS ${name}_record_financials (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        currency TEXT DEFAULT 'VND',
        transaction_type TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        due_date TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        metadata TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_${name}_cases_status ON ${tableName}(status);
      CREATE INDEX IF NOT EXISTS idx_${name}_documents_case ON ${name}_record_documents(case_id);
      CREATE INDEX IF NOT EXISTS idx_${name}_events_case_date ON ${name}_record_events(case_id, event_date);
      CREATE INDEX IF NOT EXISTS idx_${name}_financials_case ON ${name}_record_financials(case_id);
    `);
  }

  public static closeAll() {
    for (const [name, conn] of this.connections.entries()) {
      try {
        conn.close();
      } catch (err) {
        console.error(`Error closing connection for ${name}:`, err);
      }
    }
    this.connections.clear();
  }
}

export const getLitigationDb = () => DatabaseManager.getConnection("litigation");
export const getConsultationDb = () => DatabaseManager.getConnection("consultation");
export const getRepresentationDb = () => DatabaseManager.getConnection("representation");
export const getComplianceDb = () => DatabaseManager.getConnection("compliance");
export const getArbitrationDb = () => DatabaseManager.getConnection("arbitration");
export const getDomainDb = (name: string) => {
  if (!['litigation', 'consultation', 'representation', 'compliance', 'arbitration'].includes(name)) {
    throw new Error('Unsupported domain database');
  }
  return DatabaseManager.getConnection(name);
};
