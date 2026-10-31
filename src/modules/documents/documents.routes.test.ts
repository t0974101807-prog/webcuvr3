import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-document-ai-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.GEMINI_API_KEY = "";
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");

const [{ default: db }, { default: documentsRouter }, { AuthService }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./documents.routes"),
  import("../auth/auth.service"),
  import("../../system/data-access/SystemDataAccess"),
]);

const documentTestUserId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("document-ai-test-user", "unused", "Document AI Test User", "consultant").lastInsertRowid);
const documentAdminUserId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("document-route-admin", "unused", "Document Route Admin", "admin").lastInsertRowid);
db.prepare(`
  INSERT OR REPLACE INTO role_permissions (role, viewAllRecords)
  VALUES ('consultant', 0)
`).run();

for (const caseId of ["private-case-a", "private-case-b"]) {
  SystemDataAccess.saveRecord({
    id: caseId,
    title: `Document test case ${caseId}`,
    client: "Document Test Client",
    category: "Dân sự",
  } as any);
}
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 0)")
  .run("private-file-a", "private-case-a", "private-a.txt", "/unused/private-a.txt");
db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)")
  .run("private-file-a", "Confidential case content A");
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 0)")
  .run("private-file-b", "private-case-b", "private-b.txt", "/unused/private-b.txt");
db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)")
  .run("private-file-b", "Confidential case content B");
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 1)")
  .run("soft-deleted-file", "private-case-a", "deleted.txt", path.join(isolatedRoot, "deleted.txt"));
db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)")
  .run("soft-deleted-file", "Soft-deleted confidential text");
const activeDocumentPath = path.join(isolatedRoot, "active.txt");
writeFileSync(activeDocumentPath, "Active document content");
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 0)")
  .run("active-file", "private-case-a", "active.txt", activeDocumentPath);
db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)")
  .run("active-file", "Active extracted text");

const app = express();
app.use(express.json());
app.use(documentsRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

function authHeader(role = "consultant") {
  const userId = role === "admin" ? documentAdminUserId : documentTestUserId;
  const username = role === "admin" ? "document-route-admin" : "document-ai-test-user";
  const name = role === "admin" ? "Document Route Admin" : "Document AI Test User";
  const sessionId = `document-ai-test-session-${userId}`;
  if (!AuthService.isLoginSessionActive(userId, sessionId)) {
    assert.equal(AuthService.claimLoginSession(userId, sessionId, Date.now() + 60 * 60 * 1000), true);
  }
  const token = AuthService.generateJwtToken({
    id: userId,
    username,
    name,
    role,
  }, sessionId);
  return { Authorization: `Bearer ${token}` };
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("AI summary rejects a missing case ID instead of querying every stored document", async () => {
  const response = await fetch(`${baseUrl}/ai/summary`, {
    method: "POST",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), { error: "Mã hồ sơ không hợp lệ." });
});

test("AI summary denies a case outside the authenticated user's access scope", async () => {
  const response = await fetch(`${baseUrl}/ai/summary`, {
    method: "POST",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ caseId: "private-case-a" }),
  });
  const result = await response.json();

  assert.equal(response.status, 403, JSON.stringify(result));
  assert.deepEqual(result, { error: "Bạn không có quyền truy cập hồ sơ này." });
});

test("case document search index includes extracted text added after database startup", () => {
  const matches = db.prepare(`
    SELECT files.id
    FROM case_text_fts
    JOIN case_text ON case_text.rowid = case_text_fts.rowid
    JOIN files ON files.id = case_text.file_id
    WHERE case_text_fts MATCH ?
      AND (files.is_deleted = 0 OR files.is_deleted IS NULL)
  `).all('"confidential" "content"') as { id: string }[];

  assert.deepEqual(matches.map((row) => row.id).sort(), ["private-file-a", "private-file-b"]);
});

test("soft-deleted files cannot be read through the direct text endpoint", async () => {
  const response = await fetch(`${baseUrl}/files/text/soft-deleted-file`, {
    headers: authHeader("admin"),
  });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "File not found" });
});

test("download errors do not disclose a stored filesystem path", async () => {
  const response = await fetch(`${baseUrl}/files/download/soft-deleted-file`, {
    headers: authHeader("admin"),
  });
  const result = await response.json();

  assert.equal(response.status, 404);
  assert.deepEqual(result, { error: "File not found" });
});

test("authorized users can still read active document text", async () => {
  const response = await fetch(`${baseUrl}/files/text/active-file`, {
    headers: authHeader("admin"),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Active extracted text" });
});

test("authorized users can still download active documents", async () => {
  const response = await fetch(`${baseUrl}/files/download/active-file`, {
    headers: authHeader("admin"),
  });

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "Active document content");
});

test("users without access to a case cannot read its file or extracted text", async () => {
  for (const endpoint of ["/files/download/active-file", "/files/text/active-file"]) {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      headers: authHeader(),
    });

    assert.equal(response.status, 403, endpoint);
  }
});
