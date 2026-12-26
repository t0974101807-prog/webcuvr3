import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-hr-ai-assistant-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.AI_ENABLED = "true";
process.env.GEMINI_API_KEY = "";
process.env.AI_SECRETS_ENCRYPTION_KEY = "d".repeat(64);
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: hrmRouter }, { AuthService }, { encryptSecret }] = await Promise.all([
  import("../../db/database"),
  import("./hrm.routes"),
  import("../auth/auth.service"),
  import("../../services/secretEncryption"),
]);

const managerId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'manager', 'INTERNAL')
`).run("hr-ai-test-manager", "Synthetic HR Manager").lastInsertRowid);
const employeeId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type, salary)
  VALUES (?, 'unused-test-hash', ?, 'lawyer', 'INTERNAL', ?)
`).run("hr-ai-test-employee", "Synthetic Payroll Employee", "98765432").lastInsertRowid);
const regularStaffId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'lawyer', 'INTERNAL')
`).run("hr-ai-test-staff", "Synthetic Regular Staff").lastInsertRowid);
db.prepare(`
  INSERT OR REPLACE INTO role_permissions (role, manageHR, manageUsers, manageFinance)
  VALUES ('manager', 1, 1, 0)
`).run();
db.prepare(`
  INSERT INTO ai_providers
    (name, provider_type, api_key, api_url, default_model, task_assignment, temperature, max_tokens, is_active, created_at)
  VALUES (?, 'custom', ?, ?, ?, 'all', 0.2, 128, 1, ?)
`).run(
  "Synthetic HR Assistant Provider",
  encryptSecret("synthetic-hr-provider-key"),
  "https://synthetic-hr-provider.test/v1",
  "synthetic-hr-model",
  new Date().toISOString(),
);
db.prepare(`
  INSERT INTO monthly_payrolls (user_id, month, year, gross, net)
  VALUES (?, 11, 2026, 98765432, 87654321)
`).run(employeeId);

function createToken(id: number, username: string, name: string, role: string) {
  const sessionId = `hr-ai-test-session-${id}-${randomUUID()}`;
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60 * 60 * 1000), true);
  return AuthService.generateJwtToken({ id, username, name, role }, sessionId);
}
const managerToken = createToken(managerId, "hr-ai-test-manager", "Synthetic HR Manager", "manager");
const staffToken = createToken(regularStaffId, "hr-ai-test-staff", "Synthetic Regular Staff", "lawyer");

const app = express();
app.use(express.json());
app.use("/api/hr", hrmRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const originalFetch = globalThis.fetch;
after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("HR AI assistant forwards only the explicit synthetic question, not payroll records", async () => {
  let providerBody: Record<string, any> | undefined;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    providerBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Synthetic HR answer; verify the payroll calculation." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const question = "Give general guidance on a synthetic payroll calculation; use no employee records.";

  try {
    const response = await originalFetch(`${baseUrl}/api/hr/ai-assistant`, {
      method: "POST",
      headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const result = await response.json();
    const providerPrompt = JSON.stringify(providerBody?.messages || []);

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(result.answer, "Synthetic HR answer; verify the payroll calculation.");
    assert.match(providerPrompt, /Synthetic payroll calculation/i);
    assert.doesNotMatch(providerPrompt, /Synthetic Payroll Employee|98765432|87654321/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("HR AI assistant denies staff without HR-management permission before provider access", async () => {
  let providerCalls = 0;
  globalThis.fetch = async input => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input);
    providerCalls += 1;
    throw new Error("Provider must not be called for unauthorized HR requests.");
  };

  try {
    const response = await originalFetch(`${baseUrl}/api/hr/ai-assistant`, {
      method: "POST",
      headers: { Authorization: `Bearer ${staffToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Synthetic HR question" }),
    });
    assert.equal(response.status, 403);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
