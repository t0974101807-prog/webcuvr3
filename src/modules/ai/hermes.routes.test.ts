import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-hermes-agent-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD ||= randomBytes(32).toString("hex");
process.env.AI_SECRETS_ENCRYPTION_KEY = "b".repeat(64);
process.env.HERMES_API_URL = "http://hermes.test/v1";
process.env.HERMES_API_KEY = "hermes-test-key";
process.env.HERMES_MODEL = "gpt-4o-mini";
process.env.HERMES_PROVIDER = "openai";

const [{ default: db }, { default: hermesRouter }, { AuthService }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./hermes.routes"),
  import("../auth/auth.service"),
  import("../../system/data-access/SystemDataAccess"),
]);

SystemDataAccess.saveRecord({
  id: "hermes-authorized-case",
  title: "Hermes test case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "hermes-lawyer",
});
SystemDataAccess.saveRecord({
  id: "hermes-private-case",
  title: "Private Hermes case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "someone-else",
});

for (const [username, role, accountType] of [
  ["hermes-admin", "admin", "INTERNAL"],
  ["hermes-lawyer", "lawyer", "INTERNAL"],
  ["hermes-customer", "client", "CUSTOMER"],
] as const) {
  db.prepare("INSERT INTO users (username, password, name, role, account_type) VALUES (?, ?, ?, ?, ?)")
    .run(username, "unused", username, role, accountType);
}

db.prepare(`
  UPDATE role_permissions
  SET viewAllRecords = 0, viewPersonalRecords = 1, editPersonalRecords = 1
  WHERE role = 'lawyer'
`).run();

const app = express();
app.use(express.json());
app.use("/api/ai/hermes", hermesRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const sessionIds = new Map<number, string>();
function authHeader(username: string) {
  const user = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(username) as {
    id: number;
    username: string;
    role: string;
  };
  let sessionId = sessionIds.get(user.id);
  if (!sessionId) {
    sessionId = `hermes-test-session-${user.id}`;
    if (!AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000)) {
      throw new Error("Unable to create isolated Hermes test login session.");
    }
    sessionIds.set(user.id, sessionId);
  }
  const token = AuthService.generateJwtToken({
    id: user.id,
    username: user.username,
    name: user.username,
    role: user.role,
  }, sessionId);
  return { Authorization: `Bearer ${token}` };
}

const originalFetch = globalThis.fetch;
after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("Hermes routes reject external users before checking backend configuration", async () => {
  const response = await fetch(`${baseUrl}/api/ai/hermes/ask`, {
    method: "POST",
    headers: { ...authHeader("hermes-customer"), "Content-Type": "application/json" },
    body: JSON.stringify({ workflow: "case_research", caseId: "hermes-authorized-case", prompt: "summary" }),
  });
  assert.equal(response.status, 403);
});

test("Hermes returns case data only to the assigned user", async () => {
  let transmittedMessages: Array<{ role: string; content: string }> = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    if (!String(input).endsWith("/chat/completions")) {
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    transmittedMessages = JSON.parse(String(init?.body)).messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Tóm tắt hồ sơ." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const response = await fetch(`${baseUrl}/api/ai/hermes/ask`, {
    method: "POST",
    headers: { ...authHeader("hermes-lawyer"), "Content-Type": "application/json" },
    body: JSON.stringify({
      workflow: "case_research",
      caseId: "hermes-private-case",
      prompt: "Tóm tắt vụ việc",
    }),
  });
  const result = await response.json();

  assert.equal(response.status, 403);
  assert.equal(result.success, false);
  assert.deepEqual(transmittedMessages, []);
});

test("Hermes case-status changes require an approval proposal", async () => {
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    if (!String(input).endsWith("/chat/completions")) {
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const request = JSON.parse(String(init?.body));
    const systemPrompt = request.messages[0].content as string;
    assert.match(systemPrompt, /Đang xử lý/);
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: "Đề xuất trạng thái cập nhật.\n[LEGALOS_CASE_STATUS_PROPOSAL] {\"status\":\"Chờ xác nhận\",\"reason\":\"Cần người dùng duyệt\"}",
        },
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const createResponse = await fetch(`${baseUrl}/api/ai/hermes/ask`, {
    method: "POST",
    headers: { ...authHeader("hermes-lawyer"), "Content-Type": "application/json" },
    body: JSON.stringify({
      workflow: "case_update",
      caseId: "hermes-authorized-case",
      prompt: "Đề xuất đổi trạng thái",
    }),
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 200, JSON.stringify(created));
  assert.ok(created.proposal, JSON.stringify(created));
  assert.equal(created.proposal.type, "case_status");
  assert.equal(
    SystemDataAccess.getRecordById("hermes-authorized-case")?.status,
    "Đang xử lý",
  );

  const approveResponse = await fetch(
    `${baseUrl}/api/ai/hermes/proposals/${created.proposal.id}/approve`,
    {
      method: "POST",
      headers: authHeader("hermes-lawyer"),
    },
  );
  assert.equal(approveResponse.status, 200);
  assert.equal(
    SystemDataAccess.getRecordById("hermes-authorized-case")?.status,
    "Chờ xác nhận",
  );

  const repeatApproval = await fetch(
    `${baseUrl}/api/ai/hermes/proposals/${created.proposal.id}/approve`,
    {
      method: "POST",
      headers: authHeader("hermes-lawyer"),
    },
  );
  assert.equal(repeatApproval.status, 404);
});
