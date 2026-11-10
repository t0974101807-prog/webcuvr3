import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

test("database startup preserves existing legal documents", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legal-documents-startup-"));
  const databasePath = path.join(directory, "lawfirm.db");
  const moduleUrl = pathToFileURL(path.resolve("src/db/database.ts")).href;
  const checkStartup = `
    import Database from "better-sqlite3";
    const seedDb = new Database(process.env.SQLITE_DB_PATH);
    seedDb.exec(\`
      CREATE TABLE legal_documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        document_number TEXT,
        issue_date TEXT,
        effective_date TEXT,
        agency TEXT,
        signer TEXT,
        content TEXT,
        status TEXT,
        summary TEXT,
        category TEXT,
        created_at TEXT
      )
    \`);
    seedDb.prepare(
      "INSERT INTO legal_documents (title, document_number, category) VALUES (?, ?, ?)"
    ).run("Hồ sơ pháp lý hiện có", "DOC-001", "Pháp luật");
    seedDb.prepare(
      "INSERT INTO legal_documents (title, document_number, category) VALUES (?, ?, ?)"
    ).run("Văn bản tôn giáo do người dùng lưu", "DOC-002", "Tôn giáo & Phật giáo");
    seedDb.close();

    const { default: db } = await import(${JSON.stringify(moduleUrl)});
    const documents = db.prepare(
      "SELECT title, document_number, category FROM legal_documents ORDER BY document_number"
    ).all();
    if (documents.length !== 2
      || documents[0].document_number !== "DOC-001"
      || documents[1].document_number !== "DOC-002") {
      throw new Error("Database startup did not preserve existing legal documents.");
    }
    db.close();
  `;

  try {
    try {
      execFileSync(
        process.execPath,
        ["--import", "tsx", "--input-type=module", "-e", checkStartup],
        {
          env: {
            ...process.env,
            NODE_ENV: "test",
            SQLITE_DATA_DIR: directory,
            SQLITE_DB_PATH: databasePath,
            ADMIN_INITIAL_PASSWORD: randomBytes(32).toString("hex"),
            SEED_DEMO_LEGAL_DOCUMENTS: "false",
          },
          stdio: "pipe",
          timeout: 30_000,
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      assert.fail(`Database startup changed existing legal documents: ${message}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
