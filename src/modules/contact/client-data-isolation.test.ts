import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import jwt from "jsonwebtoken";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-client-isolation-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { config },
  { requirePermission, requireRoles, requireAdmin },
  { canAccountAccessLiveChat },
] = await Promise.all([
  import("../../db/database"),
  import("../../config/env"),
  import("../../middleware/auth"),
  import("./liveChatCapability"),
]);

type TestClient = {
  id: number;
  username: string;
  name: string;
  phone: string;
  role: string;
  accountType: string;
  token: string;
};

function createPortalUser(
  username: string,
  phone: string,
  name: string,
  role: string,
  accountType: string,
  caseId = "",
): TestClient {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, phone, account_type, case_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(username, "unused-test-hash", name, role, phone, accountType, caseId);
  const id = Number(result.lastInsertRowid);
  const sid = randomUUID();
  db.prepare("INSERT INTO account_login_sessions (user_id, session_id, expires_at) VALUES (?, ?, ?)")
    .run(id, sid, Date.now() + 60_000);
  const token = jwt.sign({
    id,
    username,
    name,
    phone,
    role,
    account_type: accountType,
    case_id: caseId,
    sid,
  }, config.SESSION_SECRET);
  return { id, username, name, phone, role, accountType, token };
}

function createClient(username: string, phone: string, name = "Staging Shared Client"): TestClient {
  return createPortalUser(username, phone, name, "user", "CUSTOMER");
}

const clientA = createClient("staging-client-a", "0900000001");
const clientB = createClient("staging-client-b", "0900000002");
const clientC = createClient("staging-client-c", "0900000003");
const clientD = createClient("staging-client-d", "0900000003");
const clientE = createClient("staging-client-e", "0900000005", "Staging Unique Client");
const elevatedCustomer = createPortalUser(
  "staging-customer-admin",
  "0900000006",
  "Staging Customer Admin",
  "admin",
  "CUSTOMER",
);
const partnerA = createPortalUser("staging-partner-a", "0900000007", "Staging Partner A", "partner", "PARTNER");
const partnerB = createPortalUser("staging-partner-b", "0900000008", "Staging Partner B", "partner", "PARTNER");
const partnerCaseLink = createPortalUser(
  "staging-partner-case-link",
  "0900000012",
  "Staging Partner Case Link",
  "partner",
  "PARTNER",
  "STAGING-PARTNER-LINKED-CASE",
);
const partnerDuplicateName = createPortalUser(
  "staging-partner-duplicate",
  "0900000011",
  partnerA.name,
  "partner",
  "PARTNER",
);
const elevatedPartner = createPortalUser(
  "staging-partner-admin",
  "0900000009",
  "Staging Partner Admin",
  "admin",
  "PARTNER",
);
const internalAdmin = createPortalUser(
  "staging-internal-admin",
  "0900000010",
  "Staging Internal Admin",
  "admin",
  "INTERNAL",
);

db.prepare(`
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes)
  VALUES (?, ?, ?, 'Staging', '2026-10-11T10:00:00Z', 'consultation', ?)
`).run("staging-appt-a", clientA.name, clientA.phone, "CLIENT_A_PRIVATE_SENTINEL");
db.prepare(`
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes)
  VALUES (?, ?, ?, 'Staging', '2026-10-11T11:00:00Z', 'consultation', ?)
`).run("staging-appt-b", clientB.name, clientB.phone, "CLIENT_B_PRIVATE_SENTINEL");
db.prepare(`
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes)
  VALUES (?, ?, ?, 'Staging', '2026-10-11T12:00:00Z', 'consultation', ?)
`).run("staging-appt-ambiguous", clientC.name, clientC.phone, "AMBIGUOUS_LEGACY_APPOINTMENT");
db.prepare(`
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes, client_user_id)
  VALUES (?, ?, ?, 'Staging', '2026-10-11T13:00:00Z', 'consultation', ?, ?)
`).run("staging-appt-partner-a", partnerA.name, partnerA.phone, "PARTNER_A_PRIVATE_APPOINTMENT", partnerA.id);
db.prepare(`
  INSERT INTO appointments (id, client_name, phone, category, date_time, type, notes, client_user_id)
  VALUES (?, ?, ?, 'Staging', '2026-10-11T14:00:00Z', 'consultation', ?, ?)
`).run("staging-appt-partner-b", partnerB.name, partnerB.phone, "PARTNER_B_PRIVATE_APPOINTMENT", partnerB.id);

const [{ default: contactRouter }, { default: documentsRouter }] = await Promise.all([
  import("./contact.routes"),
  import("../documents/documents.routes"),
]);
const [{ default: casesRouter }, { SystemDataAccess }] = await Promise.all([
  import("../cases/cases.routes"),
  import("../../system/data-access/SystemDataAccess"),
]);

for (const record of [
  {
    id: "staging-case-customer-admin",
    systemId: "STAGING-CASE-CUSTOMER-ADMIN",
    title: "Customer admin's linked case",
    client: elevatedCustomer.name,
    clientPhone: elevatedCustomer.phone,
    category: "Dân sự",
  },
  {
    id: "staging-case-partner-a",
    systemId: "STAGING-CASE-PARTNER-A",
    title: "Partner A assigned case",
    partner: partnerA.name,
    partnerUserId: partnerA.id,
    category: "Dân sự",
  },
  {
    id: "staging-case-partner-b",
    systemId: "STAGING-CASE-PARTNER-B",
    title: "PARTNER_B_PRIVATE_CASE_SENTINEL",
    partner: partnerB.name,
    category: "Dân sự",
  },
  {
    id: "staging-case-partner-linked-case-id",
    systemId: "STAGING-PARTNER-LINKED-CASE",
    title: "Partner linked case ID",
    category: "Dân sự",
  },
  {
    id: "staging-case-partner-admin",
    systemId: "STAGING-CASE-PARTNER-ADMIN",
    title: "Partner admin's assigned case",
    partner: elevatedPartner.name,
    partnerUserId: elevatedPartner.id,
    category: "Dân sự",
  },
  {
    id: "staging-case-staff-assignee",
    systemId: "STAGING-CASE-STAFF-ASSIGNEE",
    title: "Partner name in internal staff assignment",
    mainAssignee: partnerA.name,
    relatedStaff: [partnerA.name],
    category: "Dân sự",
  },
]) {
  SystemDataAccess.saveRecord(record as any);
}

const app = express();
app.use(express.json());
app.use("/api", contactRouter);
app.use("/api", documentsRouter);
app.use("/api", casesRouter);
app.get("/api/test/internal-permission", requirePermission("manageUsers"), (_req, res) => res.json({ ok: true }));
app.get("/api/test/internal-role", requireRoles("admin"), (_req, res) => res.json({ ok: true }));
app.get("/api/test/internal-admin", requireAdmin, (_req, res) => res.json({ ok: true }));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

async function authenticatedRequest(client: TestClient, route: string, init?: RequestInit) {
  return fetch(`${baseUrl}/api/${route}`, {
    ...init,
    headers: {
      authorization: `Bearer ${client.token}`,
      ...(init?.headers || {}),
    },
  });
}

test("client appointment lists isolate accounts with the same display name", async () => {
  const response = await authenticatedRequest(clientA, "appointments");
  const appointments = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(appointments.map((appointment: { id: string }) => appointment.id), ["staging-appt-a"]);
  assert.equal(JSON.stringify(appointments).includes("CLIENT_B_PRIVATE_SENTINEL"), false);

  const ambiguousResponse = await authenticatedRequest(clientC, "appointments");
  assert.deepEqual(await ambiguousResponse.json(), []);
  assert.equal(
    (db.prepare("SELECT client_user_id FROM appointments WHERE id = ?").get("staging-appt-ambiguous") as { client_user_id: number | null }).client_user_id,
    null,
  );
});

test("customer account type keeps ERP records scoped even when its role is admin", async () => {
  const listResponse = await authenticatedRequest(elevatedCustomer, "erp-records/all");
  const listPayload = await listResponse.json();
  const records = listPayload.data as Array<{ id: string }>;

  assert.equal(listResponse.status, 200);
  assert.deepEqual(records.map((record) => record.id), ["staging-case-customer-admin"]);

  const privateCaseResponse = await authenticatedRequest(elevatedCustomer, "erp-records/detail?id=staging-case-b");
  assert.equal(privateCaseResponse.status, 404);
  assert.equal((await privateCaseResponse.text()).includes("CLIENT_B_PRIVATE_SENTINEL"), false);
});

test("partners see only assigned ERP records, including when their role is admin", async () => {
  const partnerResponse = await authenticatedRequest(partnerA, "erp-records/all");
  const partnerPayload = await partnerResponse.json();
  const partnerRecords = partnerPayload.data as Array<{ id: string }>;

  assert.equal(partnerResponse.status, 200);
  assert.deepEqual(partnerRecords.map((record) => record.id), ["staging-case-partner-a"]);
  assert.equal(partnerRecords.some((record) => record.id === "staging-case-staff-assignee"), false);

  const elevatedResponse = await authenticatedRequest(elevatedPartner, "erp-records/all");
  const elevatedPayload = await elevatedResponse.json();
  const elevatedRecords = elevatedPayload.data as Array<{ id: string }>;

  assert.equal(elevatedResponse.status, 200);
  assert.deepEqual(elevatedRecords.map((record) => record.id), ["staging-case-partner-admin"]);

  const privateCaseResponse = await authenticatedRequest(elevatedPartner, "erp-records/detail?id=staging-case-partner-b");
  assert.equal(privateCaseResponse.status, 404);
  assert.equal((await privateCaseResponse.text()).includes("PARTNER_B_PRIVATE_CASE_SENTINEL"), false);

  const duplicateNameResponse = await authenticatedRequest(partnerDuplicateName, "erp-records/all");
  const duplicateNamePayload = await duplicateNameResponse.json();
  assert.deepEqual(duplicateNamePayload.data, []);

  const duplicateNameDetail = await authenticatedRequest(
    partnerDuplicateName,
    "erp-records/detail?id=staging-case-partner-a",
  );
  assert.equal(duplicateNameDetail.status, 404);
});

test("partners can access records linked by their explicit case ID and no other records", async () => {
  const listResponse = await authenticatedRequest(partnerCaseLink, "erp-records");
  const listPayload = await listResponse.json();
  const records = listPayload.data as Array<{ id: string }>;

  assert.equal(listResponse.status, 200);
  assert.deepEqual(records.map((record) => record.id), ["staging-case-partner-linked-case-id"]);

  const linkedCaseResponse = await authenticatedRequest(
    partnerCaseLink,
    "erp-records/detail?id=staging-case-partner-linked-case-id",
  );
  assert.equal(linkedCaseResponse.status, 200);

  const unrelatedCaseResponse = await authenticatedRequest(
    partnerCaseLink,
    "erp-records/detail?id=staging-case-partner-a",
  );
  assert.equal(unrelatedCaseResponse.status, 404);
});

test("partner appointment reads and bookings are limited to the authenticated partner", async () => {
  const listResponse = await authenticatedRequest(partnerA, "appointments");
  const appointments = await listResponse.json();

  assert.equal(listResponse.status, 200);
  assert.deepEqual(appointments.map((appointment: { id: string }) => appointment.id), ["staging-appt-partner-a"]);
  assert.equal(JSON.stringify(appointments).includes("PARTNER_B_PRIVATE_APPOINTMENT"), false);

  const createResponse = await authenticatedRequest(partnerA, "appointments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientName: "Forged Partner",
      phone: partnerB.phone,
      category: "Staging",
      dateTime: "2026-10-12T10:00:00Z",
      type: "consultation",
      notes: "PARTNER_A_CREATED_SENTINEL",
    }),
  });
  const created = await createResponse.json();
  const row = db.prepare("SELECT client_name, phone, client_user_id FROM appointments WHERE id = ?").get(created.id) as {
    client_name: string;
    phone: string;
    client_user_id: number;
  };

  assert.equal(createResponse.status, 200);
  assert.equal(row.client_name, partnerA.name);
  assert.equal(row.phone, partnerA.phone);
  assert.equal(row.client_user_id, partnerA.id);
});

test("external account types cannot use internal role, permission, or admin guards", async () => {
  for (const externalUser of [elevatedCustomer, elevatedPartner]) {
    for (const route of ["internal-permission", "internal-role", "internal-admin"]) {
      const response = await authenticatedRequest(externalUser, `test/${route}`);
      assert.equal(response.status, 403, `${externalUser.accountType} must be denied ${route}`);
    }
  }
  assert.equal(canAccountAccessLiveChat(elevatedCustomer, partnerA.username), false);
  assert.equal(canAccountAccessLiveChat(elevatedPartner, partnerA.username), false);
  assert.equal(canAccountAccessLiveChat(elevatedPartner, elevatedPartner.username), true);
  assert.equal(canAccountAccessLiveChat(internalAdmin, partnerA.username), true);

  for (const route of ["internal-permission", "internal-role", "internal-admin"]) {
    const response = await authenticatedRequest(internalAdmin, `test/${route}`);
    assert.equal(response.status, 200, `internal admin must retain ${route}`);
  }
});

test("client-created appointments are owned by the authenticated account", async () => {
  const response = await authenticatedRequest(clientA, "appointments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientName: "Forged Other Client",
      phone: "0900000002",
      category: "Staging",
      dateTime: "2026-10-12T10:00:00Z",
      type: "consultation",
      notes: "CLIENT_A_CREATED_SENTINEL",
    }),
  });
  const created = await response.json();

  assert.equal(response.status, 200);
  const row = db.prepare("SELECT client_name, phone, client_user_id FROM appointments WHERE id = ?").get(created.id) as {
    client_name: string;
    phone: string;
    client_user_id: number;
  };
  assert.equal(row.client_name, clientA.name);
  assert.equal(row.phone, clientA.phone);
  assert.equal(row.client_user_id, clientA.id);
});

test("signed document lists cannot be redirected to another client's identifier", async () => {
  db.prepare(`
    INSERT INTO signed_documents (id, client_id, client_name, document_title, signed_url)
    VALUES ('staging-doc-a', ?, ?, 'Client A staging doc', 'test://a')
  `).run(clientA.username, clientA.name);
  db.prepare(`
    INSERT INTO signed_documents (id, client_id, client_name, document_title, signed_url)
    VALUES ('staging-doc-b', ?, ?, 'Client B staging doc', 'test://b')
  `).run(clientB.username, clientB.name);

  const response = await authenticatedRequest(clientA, `signed-documents?clientId=${encodeURIComponent(clientB.username)}`);
  const documents = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(documents.map((document: { id: string }) => document.id), ["staging-doc-a"]);
});

test("ERP case lists and details isolate clients who share a display name", async () => {
  SystemDataAccess.saveRecord({
    id: "staging-case-a",
    systemId: "STAGING-CASE-A",
    title: "Client A private case",
    client: clientA.name,
    clientPhone: clientA.phone,
    category: "Dân sự",
  } as any);
  SystemDataAccess.saveRecord({
    id: "staging-case-b",
    systemId: "STAGING-CASE-B",
    title: "CLIENT_B_PRIVATE_CASE_SENTINEL",
    client: clientB.name,
    clientPhone: clientB.phone,
    category: "Dân sự",
  } as any);
  SystemDataAccess.saveRecord({
    id: "staging-case-name-only",
    systemId: "STAGING-CASE-NAME-ONLY",
    title: "AMBIGUOUS_NAME_ONLY_CASE_SENTINEL",
    client: clientA.name,
    category: "Dân sự",
  } as any);
  SystemDataAccess.saveRecord({
    id: "staging-case-unique-name",
    systemId: "STAGING-CASE-UNIQUE-NAME",
    title: "UNIQUE_NAME_LEGACY_CASE_SENTINEL",
    client: clientE.name,
    category: "Dân sự",
  } as any);

  const listResponse = await authenticatedRequest(clientA, "erp-records/all");
  const listPayload = await listResponse.json();
  const list = listPayload.data as Array<{ id: string; title: string }>;

  assert.equal(listResponse.status, 200);
  assert.deepEqual(list.map((record) => record.id), ["staging-case-a"]);
  assert.equal(JSON.stringify(list).includes("CLIENT_B_PRIVATE_CASE_SENTINEL"), false);
  assert.equal(JSON.stringify(list).includes("AMBIGUOUS_NAME_ONLY_CASE_SENTINEL"), false);

  const directResponse = await authenticatedRequest(clientA, "erp-records/detail?id=staging-case-b");
  assert.equal(directResponse.status, 404);
  assert.equal((await directResponse.text()).includes("CLIENT_B_PRIVATE_CASE_SENTINEL"), false);

  const ownerResponse = await authenticatedRequest(clientB, "erp-records/detail?id=staging-case-b");
  assert.equal(ownerResponse.status, 200);
  assert.equal((await ownerResponse.text()).includes("CLIENT_B_PRIVATE_CASE_SENTINEL"), true);

  const uniqueNameResponse = await authenticatedRequest(clientE, "erp-records/all");
  const uniqueNamePayload = await uniqueNameResponse.json();
  assert.deepEqual(
    (uniqueNamePayload.data as Array<{ id: string }>).map((record) => record.id),
    ["staging-case-unique-name"],
  );
});

test("external admin roles cannot manage internal collaborative channels", async () => {
  const now = new Date().toISOString();
  const privateChannel = db.prepare(`
    INSERT INTO chat_channels (name, description, is_private, created_by, created_at)
    VALUES (?, ?, 1, ?, ?)
  `).run("internal-private-channel", "INTERNAL_PRIVATE_CHANNEL_SENTINEL", internalAdmin.id, now);

  for (const externalAdmin of [elevatedCustomer, elevatedPartner]) {
    const listResponse = await authenticatedRequest(externalAdmin, "chat/channels");
    const channels = await listResponse.json();
    assert.equal(listResponse.status, 200);
    assert.equal(JSON.stringify(channels).includes("INTERNAL_PRIVATE_CHANNEL_SENTINEL"), false);

    const createResponse = await authenticatedRequest(externalAdmin, "chat/channels", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "External-created channel" }),
    });
    assert.equal(createResponse.status, 403);
  }

  const internalResponse = await authenticatedRequest(internalAdmin, "chat/channels");
  assert.equal((await internalResponse.text()).includes("INTERNAL_PRIVATE_CHANNEL_SENTINEL"), true);
  assert.equal(
    Number((db.prepare("SELECT COUNT(*) as count FROM chat_channels WHERE name = 'external-created-channel'").get() as { count: number }).count),
    0,
  );
  assert.ok(Number(privateChannel.lastInsertRowid) > 0);
});

test("chat search returns public content but excludes private channels outside the client's membership", async () => {
  const now = new Date().toISOString();
  const privateChannel = db.prepare(`
    INSERT INTO chat_channels (name, description, is_private, created_by, created_at)
    VALUES (?, ?, 1, ?, ?)
  `).run("client-b-private-channel", "CLIENT_B_PRIVATE_CHANNEL_SENTINEL", clientB.id, now);
  const publicChannel = db.prepare(`
    INSERT INTO chat_channels (name, description, is_private, created_by, created_at)
    VALUES (?, ?, 0, ?, ?)
  `).run("staging-public-channel", "STAGING_PUBLIC_CHANNEL_SENTINEL", clientB.id, now);

  db.prepare(`
    INSERT INTO chat_channel_members (channel_id, user_id, joined_at)
    VALUES (?, ?, ?)
  `).run(privateChannel.lastInsertRowid, clientB.id, now);
  db.prepare(`
    INSERT INTO chat_messages (channel_id, sender_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run(privateChannel.lastInsertRowid, clientB.id, "CLIENT_B_PRIVATE_MESSAGE_SENTINEL", now);
  db.prepare(`
    INSERT INTO chat_messages (channel_id, sender_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `).run(publicChannel.lastInsertRowid, clientB.id, "STAGING_PUBLIC_MESSAGE_SENTINEL", now);

  const response = await authenticatedRequest(clientA, "chat/search?q=sentinel");
  const result = await response.json();
  const serialized = JSON.stringify(result);

  assert.equal(response.status, 200);
  assert.equal(serialized.includes("STAGING_PUBLIC_CHANNEL_SENTINEL"), true);
  assert.equal(serialized.includes("STAGING_PUBLIC_MESSAGE_SENTINEL"), true);
  assert.equal(serialized.includes("CLIENT_B_PRIVATE_CHANNEL_SENTINEL"), false);
  assert.equal(serialized.includes("CLIENT_B_PRIVATE_MESSAGE_SENTINEL"), false);
});

test("case-channel lookup denies a client access to another client's case without creating a channel", async () => {
  SystemDataAccess.saveRecord({
    id: "staging-case-b-chat",
    systemId: "STAGING-CASE-B-CHAT",
    title: "CLIENT_B_PRIVATE_CHAT_CASE_SENTINEL",
    client: clientB.name,
    clientPhone: clientB.phone,
    category: "Dân sự",
  } as any);
  const channelCountBefore = (db.prepare("SELECT COUNT(*) as count FROM chat_channels").get() as { count: number }).count;

  const response = await authenticatedRequest(clientA, "chat/case-channel/staging-case-b-chat");
  const body = await response.text();
  const channelCountAfter = (db.prepare("SELECT COUNT(*) as count FROM chat_channels").get() as { count: number }).count;

  assert.equal(response.status, 403);
  assert.equal(body.includes("CLIENT_B_PRIVATE_CHAT_CASE_SENTINEL"), false);
  assert.equal(channelCountAfter, channelCountBefore);
});
