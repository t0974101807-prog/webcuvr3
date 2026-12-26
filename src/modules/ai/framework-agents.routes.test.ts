import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-framework-agents-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD ||= randomBytes(32).toString("hex");
process.env.AI_SECRETS_ENCRYPTION_KEY = "b".repeat(64);
process.env.AGENT_RUNTIME_API_URL = "http://agent-runtime.test";
process.env.AGENT_RUNTIME_API_KEY = "a".repeat(64);

const [{ default: db }, { default: frameworkAgentsRouter }, { AuthService }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./framework-agents.routes"),
  import("../auth/auth.service"),
  import("../../system/data-access/SystemDataAccess"),
]);

SystemDataAccess.saveRecord({
  id: "framework-authorized-case",
  title: "Framework authorized case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "framework-lawyer",
});
SystemDataAccess.saveRecord({
  id: "framework-private-case",
  title: "Framework private case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "someone-else",
});

for (const [username, role, accountType] of [
  ["framework-lawyer", "lawyer", "INTERNAL"],
  ["framework-customer", "client", "CUSTOMER"],
] as const) {
  db.prepare("INSERT INTO users (username, password, name, role, account_type) VALUES (?, ?, ?, ?, ?)")
    .run(username, "unused", username, role, accountType);
}
db.prepare(`
  UPDATE role_permissions
  SET viewAllRecords = 0, viewPersonalRecords = 1
  WHERE role = 'lawyer'
`).run();

const app = express();
app.use(express.json());
app.use("/api/ai/framework-agents", frameworkAgentsRouter);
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
    sessionId = `framework-test-session-${user.id}`;
    if (!AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000)) {
      throw new Error("Unable to create isolated framework-agent test login session.");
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

test("framework agent routes reject external users before contacting the runtime", async () => {
  let runtimeCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    runtimeCalls += 1;
    throw new Error("Runtime must not be contacted.");
  };
  const response = await fetch(`${baseUrl}/api/ai/framework-agents/ask`, {
    method: "POST",
    headers: { ...authHeader("framework-customer"), "Content-Type": "application/json" },
    body: JSON.stringify({ agentId: "langgraph", caseId: "framework-authorized-case", prompt: "summary" }),
  });
  assert.equal(response.status, 403, await response.text());
  assert.equal(runtimeCalls, 0);
});

test("framework agent routes refuse inaccessible cases before contacting the runtime", async () => {
  let runtimeCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    runtimeCalls += 1;
    throw new Error("Runtime must not be contacted.");
  };
  const response = await fetch(`${baseUrl}/api/ai/framework-agents/ask`, {
    method: "POST",
    headers: { ...authHeader("framework-lawyer"), "Content-Type": "application/json" },
    body: JSON.stringify({ agentId: "langgraph", caseId: "framework-private-case", prompt: "summary" }),
  });
  assert.equal(response.status, 403, await response.text());
  assert.equal(runtimeCalls, 0);
});

test("framework agent routes forward only the authorized case context", async () => {
  let systemPrompt = "";
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    if (String(input).endsWith("/health")) {
      return new Response(JSON.stringify({
        status: "ok",
        frameworks: ["langgraph", "autogen", "crewai", "smolagents"],
        toolsEnabled: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const body = JSON.parse(String(init?.body)) as { system_prompt: string };
    systemPrompt = body.system_prompt;
    return new Response(JSON.stringify({ text: "Bản nháp cần rà soát." }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const response = await fetch(`${baseUrl}/api/ai/framework-agents/ask`, {
    method: "POST",
    headers: { ...authHeader("framework-lawyer"), "Content-Type": "application/json" },
    body: JSON.stringify({ agentId: "langgraph", caseId: "framework-authorized-case", prompt: "summary" }),
  });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.text, "Bản nháp cần rà soát.");
  assert.match(systemPrompt, /Framework authorized case/);
  assert.doesNotMatch(systemPrompt, /Framework private case/);
});
