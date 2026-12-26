import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-crm-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: crmRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./crm.routes"),
  import("../auth/auth.service"),
]);

function createStaff(username: string, role = "lawyer") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, 'INTERNAL')
  `).run(username, username, role);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  return {
    id,
    token: AuthService.generateJwtToken({ id, username, name: username, role }, sessionId),
  };
}

const lawyerA = createStaff("crm-test-lawyer-a");
const lawyerB = createStaff("crm-test-lawyer-b");
const admin = createStaff("crm-test-admin", "admin");
const app = express();
app.use(express.json());
app.use("/api", crmRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

async function request(pathname: string, token?: string, method = "GET", body?: unknown) {
  return fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function createLead(token: string, name: string) {
  const response = await request("/api/crm/leads", token, "POST", { name });
  assert.equal(response.status, 201);
  return (await response.json() as { id: string }).id;
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("CRM requires internal authentication and isolates leads by owner", async () => {
  const ownLeadId = await createLead(lawyerA.token, "Own CRM lead");
  const otherLeadId = await createLead(lawyerB.token, "Private CRM lead");
  const anonymous = await request("/api/crm/leads");
  const list = await request("/api/crm/leads", lawyerA.token);
  const listBody = await list.json() as { data: Array<{ id: string }> };
  const hiddenDetail = await request(`/api/crm/leads/${otherLeadId}`, lawyerA.token);
  const hiddenUpdate = await request(`/api/crm/leads/${otherLeadId}`, lawyerA.token, "PATCH", { name: "Tampered" });

  assert.equal(anonymous.status, 401);
  assert.equal(list.status, 200);
  assert.ok(listBody.data.some(lead => lead.id === ownLeadId));
  assert.equal(listBody.data.some(lead => lead.id === otherLeadId), false);
  assert.equal(hiddenDetail.status, 404);
  assert.equal(hiddenUpdate.status, 404);
  assert.equal((db.prepare("SELECT name FROM crm_leads WHERE id = ?").get(otherLeadId) as { name: string }).name, "Private CRM lead");
});

test("lead activities preserve timeline and set a follow-up reminder", async () => {
  const leadId = await createLead(lawyerA.token, "Activity lead");
  const followUpAt = new Date(testNow() + 24 * 60 * 60 * 1000).toISOString();
  const response = await request(`/api/crm/leads/${leadId}/activities`, lawyerA.token, "POST", {
    type: "follow_up",
    title: "Call back",
    content: "Discuss proposed engagement",
    next_follow_up_at: followUpAt,
  });
  const detail = await request(`/api/crm/leads/${leadId}`, lawyerA.token);
  const body = await detail.json() as { data: { activities: Array<{ title: string }>; next_follow_up_at: string } };

  assert.equal(response.status, 201);
  assert.equal(body.data.activities[0].title, "Call back");
  assert.equal(Date.parse(body.data.next_follow_up_at), Date.parse(followUpAt));
});

test("CRM validates pipeline stages and rejects external accounts", async () => {
  const leadId = await createLead(lawyerA.token, "Validation lead");
  const badStage = await request(`/api/crm/leads/${leadId}`, lawyerA.token, "PATCH", { stage: "admin" });
  const externalResult = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, 'client', 'CUSTOMER')
  `).run("crm-test-customer", "CRM Customer");
  const externalId = Number(externalResult.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(externalId, sessionId, testNow() + 60_000), true);
  const customerToken = AuthService.generateJwtToken({
    id: externalId,
    username: "crm-test-customer",
    name: "CRM Customer",
    role: "client",
    account_type: "CUSTOMER",
  }, sessionId);
  const blocked = await request("/api/crm/leads", customerToken, "GET");

  assert.equal(badStage.status, 400);
  assert.equal(blocked.status, 403);
});

test("only managers can link a lead to an existing client or ERP case", async () => {
  const clientResult = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, 'client', 'CUSTOMER')
  `).run("crm-conversion-client", "CRM Conversion Client");
  const recordId = "crm-existing-record";
  db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)").run(recordId, JSON.stringify({ id: recordId, title: "Existing case" }));
  const leadId = await createLead(lawyerA.token, "Convertible lead");
  const denied = await request(`/api/crm/leads/${leadId}/convert`, lawyerA.token, "POST", {
    entity_type: "client",
    entity_id: String(clientResult.lastInsertRowid),
  });
  const linked = await request(`/api/crm/leads/${leadId}/convert`, admin.token, "POST", {
    entity_type: "case",
    entity_id: recordId,
  });
  const repeated = await request(`/api/crm/leads/${leadId}/convert`, admin.token, "POST", {
    entity_type: "client",
    entity_id: String(clientResult.lastInsertRowid),
  });
  const row = db.prepare("SELECT stage, converted_entity_type, converted_entity_id FROM crm_leads WHERE id = ?").get(leadId) as {
    stage: string;
    converted_entity_type: string;
    converted_entity_id: string;
  };

  assert.equal(denied.status, 403);
  assert.equal(linked.status, 200);
  assert.equal(repeated.status, 409);
  assert.deepEqual(row, { stage: "won", converted_entity_type: "case", converted_entity_id: recordId });
});
