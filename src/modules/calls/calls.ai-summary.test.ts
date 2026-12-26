import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-call-ai-summary-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.AI_ENABLED = "true";
process.env.GEMINI_API_KEY = "";
process.env.AI_SECRETS_ENCRYPTION_KEY = "c".repeat(64);
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: callsRouter }, { AuthService }, { encryptSecret }] = await Promise.all([
  import("../../db/database"),
  import("./calls.routes"),
  import("../auth/auth.service"),
  import("../../services/secretEncryption"),
]);

const adminId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'admin', 'INTERNAL')
`).run("call-ai-summary-admin", "Synthetic Call Admin").lastInsertRowid);
const customerId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, 'unused-test-hash', ?, 'client', 'CUSTOMER')
`).run("call-ai-summary-customer", "Synthetic Customer").lastInsertRowid);
const userTokens = new Map<number, string>();
for (const user of [
  { id: adminId, username: "call-ai-summary-admin", name: "Synthetic Call Admin", role: "admin" },
  { id: customerId, username: "call-ai-summary-customer", name: "Synthetic Customer", role: "client", account_type: "CUSTOMER" },
]) {
  const sessionId = `call-ai-summary-session-${user.id}-${randomUUID()}`;
  assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000), true);
  userTokens.set(user.id, AuthService.generateJwtToken(user, sessionId));
}

db.prepare(`
  INSERT INTO ai_providers
    (name, provider_type, api_key, api_url, default_model, task_assignment, temperature, max_tokens, is_active, created_at)
  VALUES (?, 'custom', ?, ?, ?, 'all', 0.2, 128, 1, ?)
`).run(
  "Synthetic Call Summary Provider",
  encryptSecret("synthetic-call-provider-key"),
  "https://synthetic-call-provider.test/v1",
  "synthetic-model",
  new Date().toISOString(),
);

db.prepare(`
  INSERT INTO voip_calls (id, name, phone, type, direction, status, duration, timestamp,
    staffName, branch, dossierId, consultationNote, transcript, recordingUrl, isViolated, qcRating)
  VALUES (?, ?, ?, 'incoming', 'INBOUND', 'CONNECTED', 120, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  "call-ai-summary-private-row",
  "Synthetic Caller Name",
  "0900000999",
  "2026-11-05T01:00:00.000Z",
  "Synthetic Staff Name",
  "Synthetic Branch",
  "synthetic-case-1",
  "Synthetic consultation details must not leave the application.",
  "Synthetic private transcript",
  "https://synthetic.invalid/recording",
  1,
  "C Vi Phạm Quy Chế",
);
db.prepare(`
  INSERT INTO voip_calls (id, name, phone, type, direction, status, duration, timestamp,
    staffName, branch, dossierId, consultationNote, transcript, recordingUrl, isViolated, qcRating)
  VALUES (?, ?, ?, 'incoming', 'INBOUND', 'MISSED', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  "call-ai-summary-missed-row",
  "Another Synthetic Caller",
  "0900000888",
  "2026-11-05T02:00:00.000Z",
  "Another Synthetic Staff",
  "Another Synthetic Branch",
  "synthetic-case-2",
  "Another private consultation",
  "Another private transcript",
  "https://synthetic.invalid/other-recording",
  0,
  "",
);

const app = express();
app.use(express.json());
app.use("/api/calls", callsRouter);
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

test("call-center AI receives anonymous aggregate metrics only", async () => {
  let providerBody: Record<string, any> | undefined;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input, init);
    providerBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Synthetic aggregate call analysis." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await originalFetch(`${baseUrl}/api/calls/ai-summary`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userTokens.get(adminId)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const result = await response.json();
    const providerPrompt = String(providerBody?.messages?.[0]?.content || "");

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(result.summary, "Synthetic aggregate call analysis.");
    assert.equal(result.metrics.totalCalls, 2);
    assert.equal(result.metrics.inboundCalls, 2);
    assert.equal(result.metrics.answeredInboundCalls, 1);
    assert.equal(result.metrics.missedInboundCalls, 1);
    assert.equal(result.metrics.recordedComplianceFlags, 1);
    assert.match(providerPrompt, /Aggregate metrics JSON:/);
    assert.match(providerPrompt, /no call audio, transcripts, recordings, caller or agent details, or per-call records were analyzed/i);
    assert.doesNotMatch(providerPrompt, /Synthetic Caller Name|0900000999|Synthetic Staff Name|Synthetic Branch|synthetic-case-1|private transcript|consultation details|https:\/\/synthetic\.invalid/);
    assert.doesNotMatch(JSON.stringify(result.metrics), /Synthetic Caller|0900000999|synthetic-case-1/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("call-center AI summary rejects unauthenticated and external accounts before provider access", async () => {
  let providerCalls = 0;
  globalThis.fetch = async input => {
    if (String(input).startsWith(baseUrl)) return originalFetch(input);
    providerCalls += 1;
    throw new Error("Provider must not be called for unauthorized users.");
  };

  try {
    const anonymous = await originalFetch(`${baseUrl}/api/calls/ai-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const customer = await originalFetch(`${baseUrl}/api/calls/ai-summary`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${userTokens.get(customerId)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });

    assert.equal(anonymous.status, 401);
    assert.equal(customer.status, 403);
    assert.equal(providerCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
