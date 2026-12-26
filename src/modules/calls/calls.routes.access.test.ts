import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-call-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { config }, { default: callsRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("../../config/env"),
  import("./calls.routes"),
  import("../auth/auth.service"),
]);

function createStaff(username: string, name: string, role = "lawyer") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, 'INTERNAL')
  `).run(username, name, role);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  if (!AuthService.claimLoginSession(id, sessionId, testNow() + 60_000)) {
    throw new Error(`Could not establish test session for ${username}`);
  }
  return {
    name,
    token: AuthService.generateJwtToken({ id, username, name, role }, sessionId),
  };
}

function createCustomer(username: string, name: string) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, 'client', 'CUSTOMER')
  `).run(username, name);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  if (!AuthService.claimLoginSession(id, sessionId, testNow() + 60_000)) {
    throw new Error(`Could not establish test session for ${username}`);
  }
  return AuthService.generateJwtToken({ id, username, name, role: "client", account_type: "CUSTOMER" }, sessionId);
}

const lawyerA = createStaff("staging-lawyer-a", "Staging Lawyer A");
const lawyerB = createStaff("staging-lawyer-b", "Staging Lawyer B");
const shortNameLawyer = createStaff("staging-short-name-lawyer", "Lawyer");
const manager = createStaff("staging-call-manager", "Staging Call Manager", "admin");
const customerToken = createCustomer("staging-call-customer", "Staging Call Customer");
db.prepare("INSERT INTO voip_calls (id, name, staffName, consultationNote) VALUES (?, ?, ?, ?)")
  .run("staging-call-a", "Synthetic Client", lawyerA.name, "Original note A");
db.prepare("INSERT INTO voip_calls (id, name, staffName, consultationNote) VALUES (?, ?, ?, ?)")
  .run("staging-call-b", "Synthetic Client", lawyerB.name, "Original note B");
db.prepare("INSERT INTO voip_calls (id, name, staffName, consultationNote) VALUES (?, ?, ?, ?)")
  .run("staging-call-delete", "Synthetic Client", lawyerA.name, "Delete permission fixture");
db.prepare("INSERT INTO voip_calls (id, name, staffName, consultationNote) VALUES (?, ?, ?, ?)")
  .run("staging-call-similar-owner", "Synthetic Client", "Senior Lawyer", "Another lawyer's call");
db.prepare("INSERT INTO call_events (event_id, call_id, event_type, event_time, employee_id, metadata) VALUES (?, ?, ?, ?, ?, ?)")
  .run("staging-call-delete-event", "staging-call-delete", "CONNECTED", new Date().toISOString(), lawyerA.name, "{}");

const app = express();
app.use(express.json());
app.use("/api/calls", callsRouter);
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

test("customer accounts cannot access internal call operations", async () => {
  for (const request of [
    { path: "/api/calls" },
    { path: "/api/calls", method: "POST", body: { id: "customer-call-spoof" } },
  ]) {
    const response = await fetch(`${baseUrl}${request.path}`, {
      method: request.method || "GET",
      headers: {
        authorization: `Bearer ${customerToken}`,
        ...(request.body ? { "content-type": "application/json" } : {}),
      },
      ...(request.body ? { body: JSON.stringify(request.body) } : {}),
    });
    assert.equal(response.status, 403);
  }
});

test("staff may update notes on their own call", async () => {
  const response = await fetch(`${baseUrl}/api/calls/staging-call-a`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ consultationNote: "Updated own-call note" }),
  });
  const row = db.prepare("SELECT consultationNote FROM voip_calls WHERE id = ?").get("staging-call-a") as {
    consultationNote: string;
  };

  assert.equal(response.status, 200);
  assert.equal(row.consultationNote, "Updated own-call note");
});

test("staff cannot update another employee's call", async () => {
  const response = await fetch(`${baseUrl}/api/calls/staging-call-b`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ consultationNote: "Unauthorized cross-staff update" }),
  });
  const row = db.prepare("SELECT consultationNote FROM voip_calls WHERE id = ?").get("staging-call-b") as {
    consultationNote: string;
  };

  assert.equal(response.status, 403);
  assert.equal(row.consultationNote, "Original note B");
});

test("a short staff name cannot access calls belonging to a similarly named employee", async () => {
  const detailResponse = await fetch(`${baseUrl}/api/calls/staging-call-similar-owner`, {
    headers: { authorization: `Bearer ${shortNameLawyer.token}` },
  });
  const updateResponse = await fetch(`${baseUrl}/api/calls/staging-call-similar-owner`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${shortNameLawyer.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ consultationNote: "Unauthorized similar-name update" }),
  });
  const listResponse = await fetch(`${baseUrl}/api/calls?limit=50`, {
    headers: { authorization: `Bearer ${shortNameLawyer.token}` },
  });
  const list = await listResponse.json() as { data: Array<{ id: string }> };
  const row = db.prepare("SELECT consultationNote FROM voip_calls WHERE id = ?").get("staging-call-similar-owner") as {
    consultationNote: string;
  };

  assert.equal(detailResponse.status, 403);
  assert.equal(updateResponse.status, 403);
  assert.equal(list.data.some(call => call.id === "staging-call-similar-owner"), false);
  assert.equal(row.consultationNote, "Another lawyer's call");
});

test("staff cannot attribute a newly logged call to another employee", async () => {
  const response = await fetch(`${baseUrl}/api/calls`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: "staging-call-spoof",
      name: "Synthetic Client",
      staffName: lawyerB.name,
    }),
  });
  const row = db.prepare("SELECT staffName FROM voip_calls WHERE id = ?").get("staging-call-spoof") as {
    staffName: string;
  };

  assert.equal(response.status, 200);
  assert.equal(row.staffName, lawyerA.name);
});

test("staff cannot use a call-log upsert to modify another employee's call", async () => {
  const response = await fetch(`${baseUrl}/api/calls`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: "staging-call-b",
      consultationNote: "Unauthorized upsert note",
    }),
  });
  const row = db.prepare("SELECT consultationNote FROM voip_calls WHERE id = ?").get("staging-call-b") as {
    consultationNote: string;
  };

  assert.equal(response.status, 403);
  assert.equal(row.consultationNote, "Original note B");
});

test("staff may append events to their own call", async () => {
  const response = await fetch(`${baseUrl}/api/calls/event`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      call_id: "staging-call-a",
      event_type: "CONNECTED",
    }),
  });
  const row = db.prepare("SELECT status, staffName FROM voip_calls WHERE id = ?").get("staging-call-a") as {
    status: string;
    staffName: string;
  };

  assert.equal(response.status, 200);
  assert.equal(row.status, "connected");
  assert.equal(row.staffName, lawyerA.name);
});

test("staff cannot append events to another employee's call", async () => {
  const original = db.prepare("SELECT status FROM voip_calls WHERE id = ?").get("staging-call-b") as {
    status: string | null;
  };
  const response = await fetch(`${baseUrl}/api/calls/event`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      call_id: "staging-call-b",
      event_type: "ENDED",
      event_time: new Date().toISOString(),
    }),
  });
  const row = db.prepare("SELECT status FROM voip_calls WHERE id = ?").get("staging-call-b") as {
    status: string | null;
  };
  const event = db.prepare("SELECT event_id FROM call_events WHERE call_id = ?").get("staging-call-b");

  assert.equal(response.status, 403);
  assert.equal(row.status, original.status);
  assert.equal(event, undefined);
});

test("staff cannot submit supervisor-only call quality fields", async () => {
  const response = await fetch(`${baseUrl}/api/calls`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${lawyerA.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: "staging-call-forged-qc",
      qcRating: "A+ Verified",
      qcEvaluator: "Staging Lawyer A",
    }),
  });

  assert.equal(response.status, 403);
  assert.equal(db.prepare("SELECT id FROM voip_calls WHERE id = ?").get("staging-call-forged-qc"), undefined);
});

test("management may record call quality fields", async () => {
  const response = await fetch(`${baseUrl}/api/calls`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${manager.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: "staging-call-manager-qc",
      name: "Synthetic Client",
      staffName: lawyerA.name,
      qcRating: "A+ Verified",
      qcEvaluator: manager.name,
    }),
  });
  const row = db.prepare("SELECT qcRating, qcEvaluator FROM voip_calls WHERE id = ?").get("staging-call-manager-qc") as {
    qcRating: string;
    qcEvaluator: string;
  };

  assert.equal(response.status, 200);
  assert.equal(row.qcRating, "A+ Verified");
  assert.equal(row.qcEvaluator, manager.name);
});

test("staff cannot delete even their own call or its event history", async () => {
  const response = await fetch(`${baseUrl}/api/calls/staging-call-delete`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${lawyerA.token}` },
  });

  assert.equal(response.status, 403);
  assert.ok(db.prepare("SELECT id FROM voip_calls WHERE id = ?").get("staging-call-delete"));
  assert.ok(db.prepare("SELECT event_id FROM call_events WHERE call_id = ?").get("staging-call-delete"));
});

test("management deletion removes the call and its event history", async () => {
  const response = await fetch(`${baseUrl}/api/calls/staging-call-delete`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${manager.token}` },
  });

  assert.equal(response.status, 200);
  assert.equal(db.prepare("SELECT id FROM voip_calls WHERE id = ?").get("staging-call-delete"), undefined);
  assert.equal(db.prepare("SELECT event_id FROM call_events WHERE call_id = ?").get("staging-call-delete"), undefined);
});
