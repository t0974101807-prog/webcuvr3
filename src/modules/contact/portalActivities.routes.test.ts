import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import jwt from "jsonwebtoken";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-portal-activity-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: contactRoutes }, { AuthService }, { config }] = await Promise.all([
  import("../../db/database"),
  import("./contact.routes"),
  import("../auth/auth.service"),
  import("../../config/env"),
]);

db.prepare(`
  INSERT INTO users (id, username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, ?, ?)
`).run(42, "client-42", "unused-test-hash", "Portal Client", "client", "CUSTOMER");
db.prepare(`
  INSERT INTO users (id, username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, ?, ?)
`).run(43, "manager-43", "unused-test-hash", "Portal Manager", "manager", "INTERNAL");

const app = express();
app.use(express.json());
app.use(contactRoutes);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;
const activeSessions = new Map<number, string>();

function authHeader(user: Record<string, unknown>) {
  return {
    Authorization: `Bearer ${jwt.sign({ ...user, sid: randomUUID() }, config.SESSION_SECRET)}`,
    "Content-Type": "application/json",
  };
}

function activeAuthHeader(user: Record<string, unknown>) {
  const headers = authHeader(user);
  const token = headers.Authorization.slice("Bearer ".length);
  const decoded = jwt.decode(token);
  if (!decoded || typeof decoded === "string" || typeof decoded.sid !== "string") {
    throw new Error("Test JWT is missing its session identity.");
  }

  const userId = Number(user.id);
  const previousSessionId = activeSessions.get(userId);
  if (previousSessionId) AuthService.releaseLoginSession(userId, previousSessionId);
  assert.equal(AuthService.claimLoginSession(userId, decoded.sid, testNow() + 60_000), true);
  activeSessions.set(userId, decoded.sid);
  return headers;
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("portal activity feed calculates real staff response times from client chat messages", async () => {
  db.prepare(`
    INSERT INTO live_messages (visitor_id, sender_type, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run("client-42", "visitor", "Question", "2026-03-01T10:00:00.000Z");
  db.prepare(`
    INSERT INTO live_messages (visitor_id, sender_type, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run("client-42", "admin", "Answer", "2026-03-01T10:07:30.000Z");
  db.prepare(`
    INSERT INTO live_messages (visitor_id, sender_type, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run("client-42", "admin", "Follow-up", "2026-03-01T10:08:00.000Z");

  const response = await fetch(`${baseUrl}/portal-activities`, {
    headers: activeAuthHeader({
      id: 43,
      username: "manager-43",
      name: "Portal Manager",
      role: "manager",
      account_type: "INTERNAL",
    }),
  });
  const activities = await response.json() as Array<{
    type: string;
    clientName: string;
    responseTimeMinutes: number;
  }>;
  const responses = activities.filter(activity => activity.type === "message_response");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(responses.length, 1);
  assert.equal(responses[0].clientName, "Portal Client");
  assert.equal(responses[0].responseTimeMinutes, 7.5);
});

test("authenticated portal users can log document access under their own identity", async () => {
  const response = await fetch(`${baseUrl}/portal-activities`, {
    method: "POST",
    headers: activeAuthHeader({
      id: 42,
      username: "client-42",
      name: "Portal Client",
      role: "client",
      account_type: "CUSTOMER",
    }),
    body: JSON.stringify({
      type: "document_access",
      clientId: "forged-client",
      clientName: "Forged Identity",
      documentTitle: "Case report.pdf",
      timestamp: "2000-01-01T00:00:00.000Z",
    }),
  });
  const result = await response.json() as { success: boolean; id: string };
  const row = db.prepare(`
    SELECT client_id, client_name, document_title, timestamp
    FROM portal_activities WHERE id = ?
  `).get(result.id) as Record<string, string>;

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(row.client_id, "client-42");
  assert.equal(row.client_name, "Portal Client");
  assert.equal(row.document_title, "Case report.pdf");
  assert.notEqual(row.timestamp, "2000-01-01T00:00:00.000Z");
});

test("portal activity logging rejects unauthenticated requests and unsupported event types", async () => {
  const unauthenticated = await fetch(`${baseUrl}/portal-activities`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "document_access", documentTitle: "Case report.pdf" }),
  });
  const unsupported = await fetch(`${baseUrl}/portal-activities`, {
    method: "POST",
    headers: activeAuthHeader({
      id: 42,
      username: "client-42",
      name: "Portal Client",
      role: "client",
      account_type: "CUSTOMER",
    }),
    body: JSON.stringify({ type: "arbitrary_event", documentTitle: "Case report.pdf" }),
  });

  assert.equal(unauthenticated.status, 401);
  assert.equal(unsupported.status, 400);
});
