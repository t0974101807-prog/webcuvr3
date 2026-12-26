import assert from "node:assert/strict";
import { testNow } from "../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legal-os-telephony-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.TELEPHONY_WEBHOOK_SECRET = randomBytes(32).toString("hex");
process.env.TELEPHONY_SIMULATION = "true";

const [{ default: db }, { default: telephonyRouter, activeVoipCalls }, { activeCalls }, { AuthService }] = await Promise.all([
  import("../db/database"),
  import("./telephony.controller"),
  import("../modules/calls/calls.routes"),
  import("../modules/auth/auth.service"),
]);

function createStaff(username: string, role = "lawyer") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, 'INTERNAL')
  `).run(username, username, role);
  const id = Number(result.lastInsertRowid);
  const sessionId = `telephony-test-session-${id}`;
  if (!AuthService.claimLoginSession(id, sessionId, testNow() + 60_000)) {
    throw new Error(`Could not establish test session for ${username}`);
  }
  return {
    id,
    username,
    name: username,
    role,
    token: AuthService.generateJwtToken({ id, username, name: username, role }, sessionId),
  };
}

const staffA = createStaff("telephony-test-staff-a");
const staffB = createStaff("telephony-test-staff-b");

const app = express();
app.use(express.json());
app.use("/api/telephony", telephonyRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  activeVoipCalls.delete("callback-trusted-call");
  for (const callId of activeVoipCalls.keys()) {
    if (callId.startsWith("call-sim-")) {
      activeVoipCalls.delete(callId);
      activeCalls.delete(callId);
    }
  }
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("gateway callbacks cannot overwrite trusted call ownership or caller details", async () => {
  activeVoipCalls.set("callback-trusted-call", {
    id: "callback-trusted-call",
    ownerUserId: "17",
    direction: "OUTBOUND",
    phone: "0900000017",
    name: "Synthetic Client",
    staffName: "Assigned Lawyer",
    staffRole: "lawyer",
    branch: "Hanoi",
    gateway: "configured",
    status: "DIALING",
    start_time: new Date().toISOString(),
  });

  const response = await fetch(`${baseUrl}/api/telephony/gateway/callback`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telephony-secret": process.env.TELEPHONY_WEBHOOK_SECRET!,
    },
    body: JSON.stringify({
      sessionId: "callback-trusted-call",
      status: "CONNECTED",
      ownerUserId: "999",
      staffName: "Forged Employee",
      phone: "0999999999",
      direction: "INBOUND",
      eventTime: new Date().toISOString(),
    }),
  });
  const payload = await response.json() as { call: Record<string, unknown> };
  const persistedCall = db.prepare("SELECT phone, direction, staffName FROM voip_calls WHERE id = ?")
    .get("callback-trusted-call") as { phone: string; direction: string; staffName: string };

  assert.equal(response.status, 200);
  assert.equal(payload.call.ownerUserId, "17");
  assert.equal(payload.call.staffName, "Assigned Lawyer");
  assert.equal(payload.call.phone, "0900000017");
  assert.equal(payload.call.direction, "OUTBOUND");
  assert.equal(persistedCall.phone, "0900000017");
  assert.equal(persistedCall.direction, "OUTBOUND");
  assert.equal(persistedCall.staffName, "Assigned Lawyer");
});

test("gateway callbacks fail closed when no webhook secret is configured", async () => {
  const configuredSecret = process.env.TELEPHONY_WEBHOOK_SECRET;
  delete process.env.TELEPHONY_WEBHOOK_SECRET;
  try {
    const response = await fetch(`${baseUrl}/api/telephony/gateway/callback`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-telephony-secret": "anything" },
      body: JSON.stringify({ sessionId: "unknown-call", status: "CONNECTED" }),
    });
    assert.equal(response.status, 401);
  } finally {
    process.env.TELEPHONY_WEBHOOK_SECRET = configuredSecret;
  }
});

test("simulated incoming calls are bound to the authenticated user and cannot be controlled cross-user", async () => {
  const incomingResponse = await fetch(`${baseUrl}/api/telephony/simulate-incoming`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staffA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ phone: "0900000001", name: "Synthetic Caller" }),
  });
  const incoming = await incomingResponse.json() as { call: Record<string, unknown> };
  const callId = String(incoming.call.id);

  const forbiddenResponse = await fetch(`${baseUrl}/api/telephony/control`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staffB.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ sessionId: callId, action: "answer" }),
  });
  const unchangedCall = activeVoipCalls.get(callId);

  assert.equal(incomingResponse.status, 200);
  assert.equal(incoming.call.ownerUserId, String(staffA.id));
  assert.equal(incoming.call.staffName, staffA.name);
  assert.equal(forbiddenResponse.status, 403);
  assert.equal(unchangedCall.status, "RINGING");
  assert.equal(unchangedCall.phone, "0900000001");
});

test("the owner can answer a simulated call without calling an external gateway", async () => {
  const incomingResponse = await fetch(`${baseUrl}/api/telephony/simulate-incoming`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staffA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ phone: "0900000002", name: "Synthetic Caller" }),
  });
  const incoming = await incomingResponse.json() as { call: Record<string, unknown> };
  const callId = String(incoming.call.id);

  const controlResponse = await fetch(`${baseUrl}/api/telephony/control`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staffA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ sessionId: callId, action: "answer" }),
  });
  const controlResult = await controlResponse.json() as { call: Record<string, unknown>; simulation: boolean };
  const persistedCall = db.prepare("SELECT status, phone, staffName FROM voip_calls WHERE id = ?")
    .get(callId) as { status: string; phone: string; staffName: string };

  assert.equal(controlResponse.status, 200);
  assert.equal(controlResult.simulation, true);
  assert.equal(controlResult.call.status, "CONNECTED");
  assert.equal(persistedCall.status, "connected");
  assert.equal(persistedCall.phone, "0900000002");
  assert.equal(persistedCall.staffName, staffA.name);
});
