import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-event-report-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: casesRouter }, { default: payrollRouter }, { AuthService }, { getDataScope }] = await Promise.all([
  import("../../db/database"),
  import("./cases.routes"),
  import("../payroll/payroll.routes"),
  import("../auth/auth.service"),
  import("../../middleware/auth"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType = "INTERNAL") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, ?)
  `).run(username, username, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sessionId = `event-report-test-session-${id}`;
  if (!AuthService.claimLoginSession(id, sessionId, testNow() + 60_000)) {
    throw new Error(`Could not establish test session for ${username}`);
  }
  return {
    id,
    username,
    token: AuthService.generateJwtToken({ id, username, name: username, role, account_type: accountType }, sessionId),
  };
}

const staff = createUser("event-report-staff", "lawyer");
const controller = createUser("event-report-controller", "controller");
const qualityController = createUser("event-report-qc", "prosecutor");
const outsider = createUser("event-report-outsider", "lawyer");
const customer = createUser("event-report-customer", "client", "CUSTOMER");
const externalController = createUser("event-report-external-controller", "controller", "CUSTOMER");

function createEvent(id: string) {
  db.prepare(`
    INSERT INTO system_events
      (id, title, date, startDate, start, startTime, end, endTime, type,
       created_by, created_by_id, participants, allDay)
    VALUES (?, 'Lịch kiểm thử', '2000-01-07', '2000-01-07', '14:00', '14:00',
      '15:00', '15:00', 'meeting', ?, ?, ?, 0)
  `).run(id, staff.username, String(staff.id), JSON.stringify([staff.username]));
}

createEvent("event-report-approval");
createEvent("event-report-reschedule");
db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
  .run("controller-access-test-case", "Confidential controller-scope case", "Internal Client", 1000);

const app = express();
app.use(express.json());
app.use("/api", casesRouter);
app.use("/api", payrollRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

async function request(pathname: string, token: string, method = "GET", body?: unknown) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() as any };
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("late reports require a controller/QC approval and consume approval once", async () => {
  const deniedForOutsider = await request(
    "/api/events/event-report-approval/work-report",
    outsider.token,
    "POST",
    { report: "Kết quả công việc" },
  );
  assert.equal(deniedForOutsider.response.status, 403);

  const blocked = await request(
    "/api/events/event-report-approval/work-report",
    staff.token,
    "POST",
    { report: "Kết quả công việc" },
  );
  assert.equal(blocked.response.status, 423);
  assert.equal(blocked.body.code, "REPORT_DEADLINE_PASSED");

  const explanation = await request(
    "/api/events/event-report-approval/work-report-unlock-requests",
    staff.token,
    "POST",
    { reason: "Khách hàng hoãn buổi làm việc, cần bổ sung biên bản." },
  );
  assert.equal(explanation.response.status, 200);

  const controllerQueue = await request("/api/event-report-unlock-requests", controller.token);
  assert.equal(controllerQueue.response.status, 200);
  assert.equal(controllerQueue.body.length, 1);
  assert.equal(controllerQueue.body[0].staffName, staff.username);

  const approval = await request(
    `/api/event-report-unlock-requests/${explanation.body.id}/decision`,
    qualityController.token,
    "POST",
    { decision: "approved" },
  );
  assert.equal(approval.response.status, 200);

  const saved = await request(
    "/api/events/event-report-approval/work-report",
    staff.token,
    "POST",
    { report: "Đã làm việc và thống nhất các bước tiếp theo." },
  );
  assert.equal(saved.response.status, 200);
  assert.equal(saved.body.unlockUsed, true);

  const secondLateUpdate = await request(
    "/api/events/event-report-approval/work-report",
    staff.token,
    "POST",
    { report: "Thử cập nhật lần thứ hai." },
  );
  assert.equal(secondLateUpdate.response.status, 423);

  const events = await request("/api/events", staff.token);
  const reportedEvent = events.body.find((event: any) => event.id === "event-report-approval");
  assert.equal(reportedEvent.workReport, "Đã làm việc và thống nhất các bước tiếp theo.");
  assert.equal(reportedEvent.reportUnlockStatus, "used");
});

test("a late approval cannot be used after the schedule is changed", async () => {
  const explanation = await request(
    "/api/events/event-report-reschedule/work-report-unlock-requests",
    staff.token,
    "POST",
    { reason: "Máy tính gặp sự cố nên chưa thể gửi báo cáo." },
  );
  assert.equal(explanation.response.status, 200);
  db.prepare("UPDATE system_events SET startDate = '2000-01-08', date = '2000-01-08' WHERE id = ?")
    .run("event-report-reschedule");

  const approval = await request(
    `/api/event-report-unlock-requests/${explanation.body.id}/decision`,
    controller.token,
    "POST",
    { decision: "approved" },
  );
  assert.equal(approval.response.status, 409);
  const status = db.prepare("SELECT status FROM event_report_unlock_requests WHERE id = ?")
    .get(explanation.body.id) as { status: string };
  assert.equal(status.status, "superseded");
});

test("controller case visibility follows the role permission matrix", async () => {
  const response = await request("/api/cases", controller.token);
  assert.equal(response.response.status, 200);
  assert.equal(response.body.some((record: any) => record.id === "controller-access-test-case"), false);
});

test("directors must have the configured permission while admins retain the override", async () => {
  const director = createUser("event-report-director", "director");
  const admin = createUser("event-report-admin", "admin");
  db.prepare("UPDATE role_permissions SET manageFinance = 0, manageUsers = 0 WHERE role = 'director'").run();
  db.prepare("UPDATE role_permissions SET manageFinance = 0 WHERE role = 'admin'").run();

  const directorResponse = await request("/api/revenue", director.token);
  assert.equal(directorResponse.response.status, 403);

  const adminResponse = await request("/api/revenue", admin.token);
  assert.equal(adminResponse.response.status, 200);
});

test("external accounts cannot list internal work events", async () => {
  const internalResponse = await request("/api/events", staff.token);
  assert.equal(internalResponse.response.status, 200);

  const customerResponse = await request("/api/events", customer.token);
  assert.equal(customerResponse.response.status, 403);
});

test("record data scopes honor current role permissions", () => {
  for (const role of ["director", "deputyDirector", "manager", "head_of_department", "controller"]) {
    db.prepare("UPDATE role_permissions SET viewAllRecords = 0 WHERE role = ?").run(role);
    const expectedScope = role === "controller" ? "OWN" : "ASSIGNED";
    assert.equal(getDataScope({ id: 1, role, account_type: "INTERNAL" }), expectedScope);
  }
  db.prepare("UPDATE role_permissions SET viewPersonalRecords = 0 WHERE role = 'lawyer'").run();
  assert.equal(getDataScope({ id: 1, role: "lawyer", account_type: "INTERNAL" }), "OWN");
  db.prepare("UPDATE role_permissions SET viewPersonalRecords = 1 WHERE role = 'lawyer'").run();
  db.prepare("UPDATE role_permissions SET viewAllRecords = 0 WHERE role = 'admin'").run();
  assert.equal(getDataScope({ id: 1, role: "admin", account_type: "INTERNAL" }), "ALL");
});

test("payroll list respects the director's configured finance permission", async () => {
  const director = createUser("event-report-payroll-director", "director");
  createUser("event-report-payroll-staff", "lawyer");
  db.prepare("UPDATE role_permissions SET manageFinance = 0 WHERE role = 'director'").run();

  const response = await request("/api/monthly-payrolls?month=11&year=2026", director.token);
  assert.equal(response.response.status, 200);
  assert.ok(Array.isArray(response.body));
  assert.ok(response.body.length <= 1);
  assert.ok(response.body.every((payroll: any) => payroll.user_id === director.id));
});

test("external accounts cannot administer internal quality-control rules", async () => {
  const response = await request(
    "/api/qc-rules",
    externalController.token,
    "POST",
    { code: "EXTERNAL", name: "Unauthorized", type: "test", points_effect: 1, money_effect: 0 },
  );
  assert.equal(response.response.status, 403);
});
