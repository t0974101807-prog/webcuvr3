import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-case-assignment-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { DatabaseManager },
  { default: assignmentRoutes },
  { SystemDataAccess },
  { AuthService },
] = await Promise.all([
  import("../../db/database"),
  import("../../db/DatabaseManager"),
  import("./caseAssignment.routes"),
  import("../../system/data-access/SystemDataAccess"),
  import("../auth/auth.service"),
]);
const { domainRecordEvents } = await import("../../domain/events/domainRecordEvents");

const app = express();
app.use(express.json());
app.use("/api/case-assignments", assignmentRoutes);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port.");
const baseUrl = `http://127.0.0.1:${address.port}`;

function createToken(username: string, role: string): string {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, practice_areas)
    VALUES (?, 'test-hash', ?, ?, 'INTERNAL', 'tranh_tung')
  `).run(username, username, role);
  const user = { id: Number(result.lastInsertRowid), username, name: username, role, account_type: "INTERNAL" };
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60_000), true);
  return AuthService.generateJwtToken(user, sessionId);
}

const adminToken = createToken(`assignment-admin-${randomUUID()}`, "admin");
const staffToken = createToken(`assignment-staff-${randomUUID()}`, "lawyer");
const lawyerA = `assignment-lawyer-a-${randomUUID()}`;
const lawyerB = `assignment-lawyer-b-${randomUUID()}`;
const specialistA = `assignment-specialist-a-${randomUUID()}`;
db.prepare(`
  INSERT INTO users (username, password, name, role, account_type, practice_areas)
  VALUES
    (?, 'test-hash', ?, 'lawyer', 'INTERNAL', 'tranh_tung'),
    (?, 'test-hash', ?, 'lawyer', 'INTERNAL', 'tranh_tung'),
    (?, 'test-hash', ?, 'specialist', 'INTERNAL', 'tranh_tung')
`).run(lawyerA, lawyerA, lawyerB, lawyerB, specialistA, specialistA);

const caseIds = [`assignment-case-a-${randomUUID()}`, `assignment-case-b-${randomUUID()}`];
for (const [index, id] of caseIds.entries()) {
  SystemDataAccess.saveRecord({
    id,
    title: `Assignment test case ${index + 1}`,
    category: "Tranh tụng",
    status: "Đang xử lý",
    mainAssignee: "",
  } as any);
}
const rollbackCaseIds = [`assignment-rollback-litigation-${randomUUID()}`, `assignment-rollback-consultation-${randomUUID()}`];
SystemDataAccess.saveRecord({
  id: rollbackCaseIds[0],
  title: "Rollback litigation fixture",
  category: "Tranh tụng",
  status: "Đang xử lý",
  mainAssignee: "",
} as any);
const deletedCaseId = `assignment-deleted-${randomUUID()}`;
SystemDataAccess.saveRecord({
  id: deletedCaseId,
  title: "Deleted assignment fixture",
  category: "Tranh tụng",
  status: "TRASHED",
  is_deleted: true,
  mainAssignee: "",
} as any);
const externalLawyer = `assignment-external-lawyer-${randomUUID()}`;
db.prepare(`
  INSERT INTO users (username, password, name, role, account_type, practice_areas)
  VALUES (?, 'test-hash', ?, 'lawyer', 'CLIENT', 'tranh_tung')
`).run(externalLawyer, externalLawyer);
SystemDataAccess.saveRecord({
  id: rollbackCaseIds[1],
  title: "Rollback consultation fixture",
  category: "Tư vấn",
  status: "Đang xử lý",
  mainAssignee: "",
} as any);

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
  DatabaseManager.closeAll();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("assignment options require an authorized internal manager", async () => {
  const anonymousResponse = await fetch(`${baseUrl}/api/case-assignments/options`);
  assert.equal(anonymousResponse.status, 401);

  const staffResponse = await fetch(`${baseUrl}/api/case-assignments/options`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(staffResponse.status, 403);

  const managerResponse = await fetch(`${baseUrl}/api/case-assignments/options`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(managerResponse.status, 200);
  const payload = await managerResponse.json() as {
    success: boolean;
    lawyers: Array<{ username: string }>;
    specialists: unknown[];
    records: Array<{ id: string }>;
  };
  assert.equal(payload.success, true);
  assert.ok(payload.lawyers.length >= 2);
  assert.ok(payload.specialists.length >= 1);
  assert.ok(!payload.lawyers.some((person) => person.username === externalLawyer));
  assert.ok(!payload.records.some((record) => record.id === deletedCaseId));
});

test("distribution updates lawyer and specialist access and writes an audit row per case", async () => {
  const changedIds = new Set<string>();
  const listener = (change: { id: string }) => changedIds.add(change.id);
  domainRecordEvents.on("changed", listener);
  const response = await fetch(`${baseUrl}/api/case-assignments/distribute`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      caseIds,
      lawyerMode: "area",
      specialistMode: "area",
      caseOrder: "area",
    }),
  });
  domainRecordEvents.off("changed", listener);
  const payload = await response.json() as {
    success: boolean;
    count: number;
    assignments: Array<{ caseId: string; lawyer: string; specialist: string }>;
    error?: string;
  };
  assert.equal(response.status, 200, payload.error ?? "Expected case assignment request to succeed.");
  assert.equal(payload.success, true);
  assert.equal(payload.count, 2);
  assert.deepEqual(changedIds, new Set(caseIds));
  assert.equal(new Set(payload.assignments.map((item) => item.lawyer)).size, 2);
  assert.ok(payload.assignments.every((item) => item.specialist === specialistA));

  for (const assignment of payload.assignments) {
    const record = SystemDataAccess.getRecordById(assignment.caseId) as any;
    assert.equal(record.mainAssignee, assignment.lawyer);
    assert.equal(record.assignee2, assignment.specialist);
    assert.ok(record.relatedStaff.includes(assignment.lawyer));
    assert.ok(record.relatedStaff.includes(assignment.specialist));
  }
  const auditCount = (db.prepare(`
    SELECT COUNT(*) AS count
    FROM audit_logs
    WHERE action = 'CASE_AUTO_ASSIGN' AND entityId IN (?, ?)
  `).get(...caseIds) as { count: number }).count;
  assert.equal(auditCount, 2);
});

test("distribution rolls back every database and emits no record events if audit writing fails", async () => {
  db.exec(`
    CREATE TRIGGER fail_assignment_audit
    BEFORE INSERT ON audit_logs
    WHEN NEW.action = 'CASE_AUTO_ASSIGN' AND NEW.entityId = '${rollbackCaseIds[1]}'
    BEGIN
      SELECT RAISE(ABORT, 'assignment rollback fixture');
    END
  `);
  const beforeCursors = db.prepare(`
    SELECT role, scope_key, next_user_id
    FROM case_assignment_round_robin
    ORDER BY role, scope_key
  `).all();
  const changedIds = new Set<string>();
  const listener = (change: { id: string }) => changedIds.add(change.id);
  domainRecordEvents.on("changed", listener);

  try {
    const response = await fetch(`${baseUrl}/api/case-assignments/distribute`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        caseIds: rollbackCaseIds,
        lawyerMode: "area",
        specialistMode: "area",
        caseOrder: "area",
      }),
    });

    assert.equal(response.status, 500);
    assert.equal((await response.json() as { success: boolean }).success, false);
    for (const id of rollbackCaseIds) {
      const record = SystemDataAccess.getRecordById(id) as any;
      assert.equal(record.mainAssignee, "");
      assert.equal(record.assignee2, undefined);
      assert.equal((db.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'CASE_AUTO_ASSIGN' AND entityId = ?").get(id) as { count: number }).count, 0);
    }
    assert.deepEqual(
      db.prepare(`
        SELECT role, scope_key, next_user_id
        FROM case_assignment_round_robin
        ORDER BY role, scope_key
      `).all(),
      beforeCursors,
    );
    assert.deepEqual(changedIds, new Set());
  } finally {
    domainRecordEvents.off("changed", listener);
    db.exec("DROP TRIGGER IF EXISTS fail_assignment_audit");
  }
});

test("distribution rejects invalid requests without changing assignment records", async () => {
  const response = await fetch(`${baseUrl}/api/case-assignments/distribute`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ caseIds: [], lawyerMode: "area", specialistMode: "area", caseOrder: "area" }),
  });
  assert.equal(response.status, 422);
  const record = SystemDataAccess.getRecordById(caseIds[0]) as any;
  assert.ok(record.mainAssignee);
});

test("distribution rejects deleted or missing cases without changing active records", async () => {
  for (const id of [deletedCaseId, `assignment-missing-${randomUUID()}`]) {
    const response = await fetch(`${baseUrl}/api/case-assignments/distribute`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        caseIds: [id],
        lawyerMode: "area",
        specialistMode: "area",
        caseOrder: "area",
      }),
    });
    assert.equal(response.status, 404);
    assert.equal((await response.json() as { success: boolean }).success, false);
  }

  const record = SystemDataAccess.getRecordById(caseIds[0]) as any;
  assert.ok(record.mainAssignee);
});
