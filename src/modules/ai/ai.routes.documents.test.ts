import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-ai-document-search-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.AI_ENABLED = "true";
process.env.GEMINI_API_KEY = "";
process.env.AI_SECRETS_ENCRYPTION_KEY = "a".repeat(64);
process.env.ADMIN_INITIAL_PASSWORD ||= randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: aiRouter }, { AuthService }, { encryptSecret }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./ai.routes"),
  import("../auth/auth.service"),
  import("../../services/secretEncryption"),
  import("../../system/data-access/SystemDataAccess"),
]);

SystemDataAccess.saveRecord({
  id: "ai-private-case",
  title: "AI document test case",
  client: "AI Document Client",
  category: "Dân sự",
} as any);
db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("ai-document-admin", "unused", "AI Document Admin", "admin");
db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("ai-document-consultant", "unused", "AI Document Consultant", "consultant");
db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("ai-document-specialist", "unused", "AI Document Specialist", "specialist");
db.prepare(`
  INSERT OR REPLACE INTO role_permissions (role, viewAllRecords)
  VALUES ('consultant', 0)
`).run();
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 0)")
  .run("ai-document-file", "ai-private-case", "hop-dong-noi-bo.txt", "/unused/hop-dong-noi-bo.txt");
db.prepare("INSERT INTO case_text (file_id, content) VALUES (?, ?)")
  .run("ai-document-file", "Điều khoản dịch vụ và thanh toán trong hợp đồng tư vấn nội bộ.");
db.prepare(`
  INSERT INTO ai_providers
    (name, provider_type, api_key, api_url, default_model, task_assignment, is_active, created_at)
  VALUES (?, ?, ?, ?, ?, 'all', 1, ?)
`).run("Managed AI Test Provider", "openai", encryptSecret("managed-test-key"), "https://managed.test/v1", "gpt-4o", new Date().toISOString());

const app = express();
app.use(express.json());
app.use("/api/ai", aiRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const testSessionIds = new Map<number, string>();
function authHeader(username: string) {
  const user = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get(username) as {
    id: number;
    username: string;
    role: string;
  };
  let sessionId = testSessionIds.get(user.id);
  if (!sessionId) {
    sessionId = `ai-test-session-${user.id}`;
    if (!AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000)) {
      throw new Error("Unable to create isolated AI test login session.");
    }
    testSessionIds.set(user.id, sessionId);
  }
  const token = AuthService.generateJwtToken({
    id: user.id,
    username: user.username,
    name: user.username,
    role: user.role,
  }, sessionId);
  return { Authorization: `Bearer ${token}` };
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("AI ask supplies permitted extracted document excerpts and returns their citations", async () => {
  const originalFetch = globalThis.fetch;
  let sentMessages: Array<{ role: string; content: string }> = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    const request = JSON.parse(String(init?.body));
    sentMessages = request.messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Hợp đồng có điều khoản dịch vụ và thanh toán." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader("ai-document-admin"), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Tóm tắt hồ sơ hợp đồng dịch vụ",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.match(sentMessages[1]?.content || "", /hop-dong-noi-bo\.txt/);
    assert.match(sentMessages[1]?.content || "", /Điều khoản dịch vụ và thanh toán/);
    assert.deepEqual(result.sources.map((source: { caseId: string; filename: string }) => ({
      caseId: source.caseId,
      filename: source.filename,
    })), [{ caseId: "ai-private-case", filename: "hop-dong-noi-bo.txt" }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI ask does not send extracted excerpts for cases outside the user's permission scope", async () => {
  const originalFetch = globalThis.fetch;
  let sentMessages: Array<{ role: string; content: string }> = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    const request = JSON.parse(String(init?.body));
    sentMessages = request.messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Tôi không tìm thấy tài liệu hồ sơ được phép truy cập." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader("ai-document-consultant"), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Tóm tắt hồ sơ hợp đồng dịch vụ",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.doesNotMatch(sentMessages[1]?.content || "", /hop-dong-noi-bo\.txt|Điều khoản dịch vụ và thanh toán/);
    assert.deepEqual(result.sources, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI ask does not send case excerpts to a provider selected with a user-supplied API key", async () => {
  const originalFetch = globalThis.fetch;
  let sentMessages: Array<{ role: string; content: string }> = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    const request = JSON.parse(String(init?.body));
    sentMessages = request.messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Đã xử lý yêu cầu." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader("ai-document-admin"), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Tóm tắt hồ sơ hợp đồng dịch vụ",
        customApiKey: "user-supplied-test-key",
        customProviderType: "openai",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.doesNotMatch(sentMessages[1]?.content || "", /hop-dong-noi-bo\.txt|Điều khoản dịch vụ và thanh toán/);
    assert.deepEqual(result.sources, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI function call cannot create a legal draft for a role without document-management permission", async () => {
  const originalFetch = globalThis.fetch;
  let generateCount = 0;
  const beforeCount = (db.prepare("SELECT COUNT(*) AS count FROM legal_documents").get() as { count: number }).count;

  globalThis.fetch = async (input, init) => {
    if (!String(input).includes("generativelanguage.googleapis.com")) return originalFetch(input, init);
    generateCount += 1;
    const candidate = generateCount === 1
      ? {
          content: {
            role: "model",
            parts: [{
              functionCall: {
                name: "generate_legal_document",
                args: {
                  title: "Unauthorized draft",
                  documentType: "Hợp đồng",
                  clientName: "Test client",
                  content: "Should not be persisted.",
                },
              },
            }],
          },
          finishReason: "STOP",
        }
      : {
          content: { role: "model", parts: [{ text: "Không thể tạo dự thảo do thiếu quyền." }] },
          finishReason: "STOP",
        };
    return new Response(JSON.stringify({ candidates: [candidate] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader("ai-document-specialist"), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Tạo một hợp đồng",
        customApiKey: "test-gemini-user-key",
        customProviderType: "gemini",
      }),
    });
    const result = await response.json();
    const afterCount = (db.prepare("SELECT COUNT(*) AS count FROM legal_documents").get() as { count: number }).count;

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(afterCount, beforeCount);
    assert.equal(generateCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("AI function call cannot update a task assigned to another employee", async () => {
  const originalFetch = globalThis.fetch;
  const taskId = "ai-unauthorized-task";
  db.prepare("INSERT INTO tasks (id, employee_id, title, deadline, status) VALUES (?, ?, ?, ?, ?)")
    .run(taskId, "another-employee", "Private task", "2026-12-31", "pending");
  let generateCount = 0;

  globalThis.fetch = async (input, init) => {
    if (!String(input).includes("generativelanguage.googleapis.com")) return originalFetch(input, init);
    generateCount += 1;
    const candidate = generateCount === 1
      ? {
          content: {
            role: "model",
            parts: [{
              functionCall: {
                name: "update_record_status",
                args: { targetType: "tasks", targetId: taskId, status: "completed" },
              },
            }],
          },
          finishReason: "STOP",
        }
      : {
          content: { role: "model", parts: [{ text: "Không thể cập nhật công việc do thiếu quyền." }] },
          finishReason: "STOP",
        };
    return new Response(JSON.stringify({ candidates: [candidate] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader("ai-document-specialist"), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Cập nhật công việc",
        customApiKey: "test-gemini-user-key",
        customProviderType: "gemini",
      }),
    });
    const result = await response.json();
    const task = db.prepare("SELECT status FROM tasks WHERE id = ?").get(taskId) as { status: string };

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(task.status, "pending");
    assert.equal(generateCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    db.prepare("DELETE FROM tasks WHERE id = ?").run(taskId);
  }
});
