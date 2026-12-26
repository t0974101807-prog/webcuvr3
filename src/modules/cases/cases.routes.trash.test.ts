import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-trash-routes-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.ADMIN_INITIAL_PASSWORD ||= randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: casesRoutes }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./cases.routes"),
  import("../auth/auth.service"),
]);

const app = express();
app.use(express.json());
app.use("/api", casesRoutes);

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port.");
const baseUrl = `http://127.0.0.1:${address.port}`;

function createToken(role: string, accountType = "INTERNAL"): string {
  const username = `trash-route-${role}-${randomUUID()}`;
  const row = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, email, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(username, "test-password", username, role, accountType, `${username}@example.test`, randomUUID());
  const user = { id: Number(row.lastInsertRowid), username, name: username, role, account_type: accountType };
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60_000), true);
  return AuthService.generateJwtToken(user, sessionId);
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("DELETE /trash/empty-bin purges trash instead of treating empty-bin as a record ID", async () => {
  db.prepare(`
    INSERT INTO recycle_bin (id, original_table, data, deleted_at)
    VALUES (?, 'cases', '{}', ?)
  `).run("trash-route-fixture", new Date().toISOString());

  const response = await fetch(`${baseUrl}/api/trash/empty-bin`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${createToken("admin")}` },
  });
  const body = await response.json() as { success: boolean; message?: string; error?: string };

  assert.equal(response.status, 200, body.error ?? "Expected successful empty-bin response");
  assert.equal(body.success, true);
  assert.match(body.message || "", /dọn sạch thùng rác/i);
  const remaining = db.prepare("SELECT COUNT(*) AS count FROM recycle_bin").get() as { count: number };
  assert.equal(remaining.count, 0);
});

test("DELETE /trash/empty-bin keeps the delete permission check", async () => {
  db.prepare(`
    INSERT INTO recycle_bin (id, original_table, data, deleted_at)
    VALUES (?, 'cases', '{}', ?)
  `).run("trash-route-permission-fixture", new Date().toISOString());

  const response = await fetch(`${baseUrl}/api/trash/empty-bin`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${createToken("staff")}` },
  });

  assert.equal(response.status, 403);
  const remaining = db.prepare("SELECT COUNT(*) AS count FROM recycle_bin WHERE id = ?")
    .get("trash-route-permission-fixture") as { count: number };
  assert.equal(remaining.count, 1);
});

test("DELETE /trash/delete-permanent reaches its bulk-delete validation route", async () => {
  const response = await fetch(`${baseUrl}/api/trash/delete-permanent`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${createToken("admin")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 400);
  assert.equal((await response.json() as { error: string }).error, "Danh sách ID không hợp lệ hoặc rỗng!");
});

test("DELETE /trash/delete-permanent denies external admin-role accounts", async () => {
  db.prepare(`
    INSERT INTO recycle_bin (id, original_table, data, deleted_at)
    VALUES (?, 'cases', '{}', ?)
  `).run("trash-route-external-admin-fixture", new Date().toISOString());

  const response = await fetch(`${baseUrl}/api/trash/delete-permanent`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${createToken("admin", "CUSTOMER")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ids: ["trash-route-external-admin-fixture"] }),
  });

  assert.equal(response.status, 403, JSON.stringify(await response.json()));
  const remaining = db.prepare("SELECT COUNT(*) AS count FROM recycle_bin WHERE id = ?")
    .get("trash-route-external-admin-fixture") as { count: number };
  assert.equal(remaining.count, 1);
});
