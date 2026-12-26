import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-ai-sensitive-domains-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.AI_ENABLED = "true";
process.env.GEMINI_API_KEY = "";
process.env.AI_SECRETS_ENCRYPTION_KEY = "b".repeat(64);
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: aiRouter }, { AuthService }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./ai.routes"),
  import("../auth/auth.service"),
  import("../../system/data-access/SystemDataAccess"),
]);

const lawyerId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'lawyer', 'INTERNAL')
`).run("ai-domains-lawyer", "Synthetic AI Lawyer").lastInsertRowid);
const analystId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'specialist', 'INTERNAL')
`).run("ai-domains-analyst", "Synthetic AI Analyst").lastInsertRowid);
const hrManagerId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'manager', 'INTERNAL')
`).run("ai-domains-hr-manager", "Synthetic AI HR Manager").lastInsertRowid);

for (const [role, permissions] of [
  ["lawyer", { viewAllRecords: 0, viewPersonalRecords: 1, viewEventHistory: 1, manageHR: 0, manageFinance: 0 }],
  ["specialist", { viewAllRecords: 0, viewPersonalRecords: 1, viewEventHistory: 0, manageHR: 0, manageFinance: 0 }],
  ["manager", { viewAllRecords: 1, viewPersonalRecords: 1, viewEventHistory: 1, manageHR: 1, manageFinance: 0 }],
] as const) {
  db.prepare(`
    INSERT OR REPLACE INTO role_permissions
      (role, viewAllRecords, viewPersonalRecords, viewEventHistory, manageHR, manageFinance)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    role,
    permissions.viewAllRecords,
    permissions.viewPersonalRecords,
    permissions.viewEventHistory,
    permissions.manageHR,
    permissions.manageFinance,
  );
}

SystemDataAccess.saveRecord({
  id: "ai-domain-assigned-case",
  title: "Synthetic authorized case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "Synthetic AI Lawyer",
});
SystemDataAccess.saveRecord({
  id: "ai-domain-private-case",
  title: "Synthetic private case",
  category: "Dân sự",
  status: "Đang xử lý",
  mainAssignee: "Another Synthetic Lawyer",
});

db.prepare(`
  INSERT INTO voip_calls (id, name, phone, type, status, duration, timestamp, staffName, branch,
    dossierId, dossierTitle, category, call_result, consultationNote)
  VALUES (?, ?, ?, 'incoming', 'CONNECTED', 120, ?, ?, 'Test Office', ?, ?, 'Consultation', ?, ?)
`).run(
  "ai-domain-authorized-call",
  "Synthetic Caller",
  "0900000111",
  "2026-11-05T01:00:00.000Z",
  "Synthetic AI Lawyer",
  "ai-domain-assigned-case",
  "Synthetic authorized case",
  "Synthetic authorized consultation",
  "Synthetic consultation note",
);
db.prepare(`
  INSERT INTO voip_calls (id, name, phone, type, status, duration, timestamp, staffName, branch,
    dossierId, dossierTitle, category, call_result, consultationNote)
  VALUES (?, ?, ?, 'incoming', 'CONNECTED', 120, ?, ?, 'Test Office', ?, ?, 'Consultation', ?, ?)
`).run(
  "ai-domain-private-call",
  "Synthetic Caller",
  "0900000222",
  "2026-11-05T02:00:00.000Z",
  "Another Synthetic Lawyer",
  "ai-domain-private-case",
  "Synthetic private case",
  "Synthetic private consultation sentinel",
  "Synthetic private note sentinel",
);
db.prepare("INSERT INTO employees (id, name, position, salary, dependents) VALUES (?, ?, ?, ?, ?)")
  .run("ai-domain-employee", "Synthetic Employee", "Lawyer", 76543210, 0);
db.prepare(`
  INSERT INTO monthly_payrolls (user_id, month, year, gross, net)
  VALUES (?, 11, 2026, 87654321, 76543210)
`).run(hrManagerId);

const app = express();
app.use(express.json());
app.use("/api/ai", aiRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const users = [
  { id: lawyerId, username: "ai-domains-lawyer", name: "Synthetic AI Lawyer", role: "lawyer" },
  { id: analystId, username: "ai-domains-analyst", name: "Synthetic AI Analyst", role: "specialist" },
  { id: hrManagerId, username: "ai-domains-hr-manager", name: "Synthetic AI HR Manager", role: "manager" },
];
const sessionIds = new Map<number, string>();
function authHeader(username: string) {
  const user = users.find(candidate => candidate.username === username);
  assert.ok(user);
  let sessionId = sessionIds.get(user.id);
  if (!sessionId) {
    sessionId = `ai-domains-session-${user.id}`;
    assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000), true);
    sessionIds.set(user.id, sessionId);
  }
  const token = AuthService.generateJwtToken(user, sessionId);
  return { Authorization: `Bearer ${token}` };
}

const originalFetch = globalThis.fetch;
after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

async function askAgentTool(username: string, toolName: string, args: Record<string, unknown>) {
  const providerRequests: Array<Record<string, any>> = [];
  globalThis.fetch = async (input, init) => {
    if (!String(input).includes("generativelanguage.googleapis.com")) {
      return originalFetch(input, init);
    }
    providerRequests.push(JSON.parse(String(init?.body)));
    const candidate = providerRequests.length === 1
      ? {
          content: {
            role: "model",
            parts: [{ functionCall: { name: toolName, args } }],
          },
          finishReason: "STOP",
        }
      : {
          content: { role: "model", parts: [{ text: "Synthetic analysis complete." }] },
          finishReason: "STOP",
        };
    return new Response(JSON.stringify({ candidates: [candidate] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/ask`, {
      method: "POST",
      headers: { ...authHeader(username), "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Analyze synthetic information only.",
        customApiKey: `synthetic-${randomUUID()}`,
        customProviderType: "gemini",
      }),
    });
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(providerRequests.length, 2);
    return { result, toolRoundTrip: JSON.stringify(providerRequests[1]) };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("AI call and consultation search includes assigned records but excludes private-case content", async () => {
  const { result, toolRoundTrip } = await askAgentTool("ai-domains-lawyer", "search_call_history", {
    query: "Synthetic Caller",
  });

  assert.equal(result.text, "Synthetic analysis complete.");
  assert.match(toolRoundTrip, /ai-domain-authorized-call/);
  assert.match(toolRoundTrip, /Synthetic consultation note/);
  assert.doesNotMatch(toolRoundTrip, /ai-domain-private-call|Synthetic private consultation sentinel|0900000222/);
});

test("AI call-history search returns no call data without event-history permission", async () => {
  const { toolRoundTrip } = await askAgentTool("ai-domains-analyst", "search_call_history", {
    query: "Synthetic Caller",
  });

  assert.match(toolRoundTrip, /Bạn không có quyền xem lịch sử cuộc gọi/);
  assert.doesNotMatch(toolRoundTrip, /ai-domain-authorized-call|Synthetic consultation note/);
});

test("AI employee search redacts salary unless the user has HR permission", async () => {
  const staffResult = await askAgentTool("ai-domains-lawyer", "search_system_data", {
    query: "Synthetic Employee",
    targetTable: "employees",
  });
  assert.match(staffResult.toolRoundTrip, /Synthetic Employee/);
  assert.doesNotMatch(staffResult.toolRoundTrip, /76543210/);

  const hrResult = await askAgentTool("ai-domains-hr-manager", "search_system_data", {
    query: "Synthetic Employee",
    targetTable: "employees",
  });
  assert.match(hrResult.toolRoundTrip, /Synthetic Employee/);
  assert.match(hrResult.toolRoundTrip, /76543210/);
});

test("generic AI tools do not expose payroll tables", async () => {
  const { toolRoundTrip } = await askAgentTool("ai-domains-hr-manager", "search_system_data", {
    query: "Synthetic Employee",
    targetTable: "payroll",
  });

  assert.doesNotMatch(toolRoundTrip, /87654321|76543210|ai-domain-employee/);
});
