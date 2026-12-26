import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-legal-docs-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: legalDocumentsRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./legal_documents.routes"),
  import("../auth/auth.service"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType: string) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, ?)
  `).run(username, username, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken({ id, username, name: username, role, account_type: accountType }, sessionId);
  return token;
}

const adminToken = createUser("legal-docs-access-admin", "admin", "INTERNAL");
const accountantToken = createUser("legal-docs-access-accountant", "accountant", "INTERNAL");
const externalAdminToken = createUser("legal-docs-access-external-admin", "admin", "CUSTOMER");

const app = express();
app.use(express.json());
app.use("/api/legal_documents", legalDocumentsRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("legal document history requires internal document-management permission", async () => {
  const externalResponse = await fetch(`${baseUrl}/api/legal_documents/history`, {
    headers: { authorization: `Bearer ${externalAdminToken}` },
  });
  const unprivilegedResponse = await fetch(`${baseUrl}/api/legal_documents/history`, {
    headers: { authorization: `Bearer ${accountantToken}` },
  });
  const adminResponse = await fetch(`${baseUrl}/api/legal_documents/history`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });

  assert.equal(externalResponse.status, 403);
  assert.equal(unprivilegedResponse.status, 403);
  assert.equal(adminResponse.status, 200);
});
