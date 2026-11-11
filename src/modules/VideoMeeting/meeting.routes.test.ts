import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-meeting-route-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.LIVEKIT_URL = "wss://meeting.test.invalid";
process.env.LIVEKIT_API_KEY = "test-livekit-key";
process.env.LIVEKIT_API_SECRET = randomBytes(32).toString("hex");

const [{ default: db }, { default: meetingRouter }, { AuthService }, { LitigationRepository }] = await Promise.all([
  import("../../db/database"),
  import("./meeting.routes"),
  import("../auth/auth.service"),
  import("../litigation/repositories/LitigationRepository"),
]);
(db as any).isSyncingFromFirestore = true;

function createUser(username: string, role: string, accountType: string) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, ?)
  `).run(username, username, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sessionId = `meeting-test-session-${id}`;
  if (!AuthService.claimLoginSession(id, sessionId, Date.now() + 60_000)) {
    throw new Error(`Could not establish test session for ${username}`);
  }
  return {
    id,
    token: AuthService.generateJwtToken({ id, username, name: username, role }, sessionId),
  };
}

const staff = createUser("meeting-test-staff", "lawyer", "INTERNAL");
const admin = createUser("meeting-test-admin", "admin", "INTERNAL");
const customer = createUser("meeting-test-customer", "user", "CUSTOMER");
const attendee = createUser("meeting-test-attendee", "specialist", "INTERNAL");
const outsider = createUser("meeting-test-outsider", "specialist", "INTERNAL");
const caseId = "meeting-minutes-case-1";
LitigationRepository.save({
    id: caseId,
    systemId: caseId,
    title: "Hồ sơ kiểm thử biên bản",
    category: "Tranh tụng",
    mainAssignee: "meeting-test-staff",
  });

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use("/api/meetings", meetingRouter);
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

test("only authenticated internal staff can create a meeting invite", async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/meetings/invites`, { method: "POST" });
  const customerResponse = await fetch(`${baseUrl}/api/meetings/invites`, {
    method: "POST",
    headers: { authorization: `Bearer ${customer.token}` },
  });
  const staffResponse = await fetch(`${baseUrl}/api/meetings/invites`, {
    method: "POST",
    headers: { authorization: `Bearer ${staff.token}` },
  });
  const invite = await staffResponse.json() as {
    roomName: string;
    inviteToken: string;
    token: string;
    url: string;
  };

  assert.equal(unauthenticated.status, 401);
  assert.equal(customerResponse.status, 403);
  assert.equal(staffResponse.status, 200);
  assert.match(invite.roomName, /^ad-/);
  assert.ok(invite.inviteToken);
  assert.ok(invite.token);
  assert.equal(invite.url, process.env.LIVEKIT_URL);
});

test("guest token issuance requires a valid invite bound to the requested room", async () => {
  const inviteResponse = await fetch(`${baseUrl}/api/meetings/invites`, {
    method: "POST",
    headers: { authorization: `Bearer ${staff.token}` },
  });
  const invite = await inviteResponse.json() as { roomName: string; inviteToken: string };

  const wrongRoomResponse = await fetch(`${baseUrl}/api/meetings/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ roomName: `${invite.roomName}-other`, inviteToken: invite.inviteToken }),
  });
  const guestResponse = await fetch(`${baseUrl}/api/meetings/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      roomName: invite.roomName,
      inviteToken: invite.inviteToken,
      name: "Synthetic Guest",
    }),
  });
  const guest = await guestResponse.json() as { roomName: string; token: string; name: string };

  assert.equal(wrongRoomResponse.status, 403);
  assert.equal(guestResponse.status, 200);
  assert.equal(guest.roomName, invite.roomName);
  assert.equal(guest.name, "Synthetic Guest");
  assert.ok(guest.token);
});

test("internal staff can import and retrieve text minutes for an accessible case", async () => {
  const importResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${admin.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Biên bản hòa giải",
      sourceFilename: "bien-ban.md",
      content: "# Nội dung\n\nHai bên thống nhất lịch làm việc tiếp theo.",
    }),
  });
  const created = await importResponse.json() as { id: string; title: string; sourceFilename: string };

  assert.equal(importResponse.status, 201);
  assert.equal(created.title, "Biên bản hòa giải");
  assert.equal(created.sourceFilename, "bien-ban.md");
  assert.ok(created.id);

  const listResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    headers: { authorization: `Bearer ${admin.token}` },
  });
  const listed = await listResponse.json() as {
    data: Array<{ id: string; title: string; sourceFilename: string; content?: string }>;
    pagination: { totalItems: number };
    permissions: { canImport: boolean };
  };
  assert.equal(listResponse.status, 200);
  assert.equal(listed.pagination.totalItems, 1);
  assert.equal(listed.permissions.canImport, true);
  assert.equal(listed.data[0].id, created.id);
  assert.equal("content" in listed.data[0], false);

  const detailResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes/${created.id}`, {
    headers: { authorization: `Bearer ${admin.token}` },
  });
  const detail = await detailResponse.json() as { content: string };
  assert.equal(detailResponse.status, 200);
  assert.equal(detail.content, "# Nội dung\n\nHai bên thống nhất lịch làm việc tiếp theo.");
});

test("assigned internal staff can add minutes to their case", async () => {
  const response = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Biên bản của luật sư phụ trách",
      sourceFilename: "assigned-staff.txt",
      content: "Nội dung phiên làm việc.",
    }),
  });

  assert.equal(response.status, 201);
});

test("case permissions prevent an external customer from accessing meeting minutes", async () => {
  const headers = { authorization: `Bearer ${customer.token}` };
  const listResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, { headers });
  const importResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      title: "Không được phép",
      sourceFilename: "minutes.txt",
      content: "Nội dung không được lưu.",
    }),
  });

  assert.equal(listResponse.status, 403);
  assert.equal(importResponse.status, 403);
});

test("case permissions prevent unassigned internal staff from accessing meeting minutes", async () => {
  const headers = { authorization: `Bearer ${outsider.token}` };
  const listResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, { headers });
  const importResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      title: "Không được phép",
      sourceFilename: "minutes.txt",
      content: "Nội dung không được lưu.",
    }),
  });

  assert.equal(listResponse.status, 403);
  assert.equal(importResponse.status, 403);
});

test("minutes import rejects unsupported file names and content larger than one MiB", async () => {
  const unsupportedFileResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${admin.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Tệp âm thanh",
      sourceFilename: "meeting.wav",
      content: "Không nhận dữ liệu âm thanh.",
    }),
  });
  const oversizedResponse = await fetch(`${baseUrl}/api/meetings/cases/${caseId}/minutes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${admin.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Biên bản quá lớn",
      sourceFilename: "minutes.txt",
      content: "x".repeat(1024 * 1024 + 1),
    }),
  });

  assert.equal(unsupportedFileResponse.status, 422);
  assert.equal(oversizedResponse.status, 422);
});

test("permanently deleting a case removes its imported meeting minutes", () => {
  const deletedCaseId = "meeting-minutes-case-to-delete";
  db.prepare("INSERT INTO erp_records (id, data) VALUES (?, ?)")
    .run(deletedCaseId, JSON.stringify({ id: deletedCaseId, title: "Hồ sơ xóa vĩnh viễn" }));
  db.prepare(`
    INSERT INTO meeting_minutes (id, case_id, title, content, source_filename, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    "meeting-minutes-to-delete",
    deletedCaseId,
    "Biên bản cần xóa",
    "Nội dung biên bản",
    "minutes.txt",
    1,
    new Date().toISOString(),
  );

  db.prepare("DELETE FROM erp_records WHERE id = ?").run(deletedCaseId);

  const remaining = db.prepare("SELECT COUNT(*) AS count FROM meeting_minutes WHERE case_id = ?")
    .get(deletedCaseId) as { count: number };
  assert.equal(remaining.count, 0);
});

test("internal staff can schedule a meeting for selected attendees and only invitees can see it", async () => {
  const startsAt = new Date(Date.now() + 60_000).toISOString();
  const createResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Trao đổi hồ sơ kiểm thử",
      startsAt,
      participantIds: [attendee.id],
    }),
  });
  const created = await createResponse.json() as {
    id: string;
    title: string;
    startsAt: string;
    roomName: string;
    status: string;
    participantIds: number[];
  };

  assert.equal(createResponse.status, 201);
  assert.equal(created.title, "Trao đổi hồ sơ kiểm thử");
  assert.equal(created.status, "scheduled");
  assert.match(created.roomName, /^ad-/);
  assert.deepEqual([...created.participantIds].sort((a, b) => a - b), [staff.id, attendee.id].sort((a, b) => a - b));

  const attendeeListResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    headers: { authorization: `Bearer ${attendee.token}` },
  });
  const attendeeAppointments = await attendeeListResponse.json() as Array<{ id: string }>;
  assert.equal(attendeeAppointments.some((appointment) => appointment.id === created.id), true);

  const outsiderListResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    headers: { authorization: `Bearer ${outsider.token}` },
  });
  const outsiderAppointments = await outsiderListResponse.json() as Array<{ id: string }>;
  assert.equal(outsiderAppointments.some((appointment) => appointment.id === created.id), false);

  const prematureJoinResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/join`, {
    method: "POST",
    headers: { authorization: `Bearer ${attendee.token}` },
  });
  assert.equal(prematureJoinResponse.status, 409);

  db.prepare("UPDATE meeting_appointments SET status = 'live' WHERE id = ?").run(created.id);
  const attendeeJoinResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/join`, {
    method: "POST",
    headers: { authorization: `Bearer ${attendee.token}` },
  });
  const attendeeJoin = await attendeeJoinResponse.json() as { roomName: string; token: string };
  const outsiderJoinResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/join`, {
    method: "POST",
    headers: { authorization: `Bearer ${outsider.token}` },
  });
  assert.equal(attendeeJoinResponse.status, 200);
  assert.equal(attendeeJoin.roomName, created.roomName);
  assert.ok(attendeeJoin.token);
  assert.equal(outsiderJoinResponse.status, 404);

  const unauthorizedCancelResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/cancel`, {
    method: "POST",
    headers: { authorization: `Bearer ${attendee.token}` },
  });
  const cancelStartedResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/cancel`, {
    method: "POST",
    headers: { authorization: `Bearer ${staff.token}` },
  });
  assert.equal(unauthorizedCancelResponse.status, 403);
  assert.equal(cancelStartedResponse.status, 409);
});

test("meeting appointments reject past times and external attendees", async () => {
  const pastResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ title: "Lịch cũ", startsAt: new Date(Date.now() - 60_000).toISOString() }),
  });
  const externalAttendeeResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Lịch khách hàng",
      startsAt: new Date(Date.now() + 60_000).toISOString(),
      participantIds: [customer.id],
    }),
  });

  assert.equal(pastResponse.status, 422);
  assert.equal(externalAttendeeResponse.status, 422);
});

test("the appointment creator can cancel a scheduled meeting", async () => {
  const createResponse = await fetch(`${baseUrl}/api/meetings/appointments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      title: "Cuộc họp có thể hủy",
      startsAt: new Date(Date.now() + 60_000).toISOString(),
    }),
  });
  const created = await createResponse.json() as { id: string };
  const cancelResponse = await fetch(`${baseUrl}/api/meetings/appointments/${created.id}/cancel`, {
    method: "POST",
    headers: { authorization: `Bearer ${staff.token}` },
  });
  assert.equal(cancelResponse.status, 200);
  assert.equal((await cancelResponse.json() as { status: string }).status, "cancelled");
});

test("adversarial review routes are registered and restricted to participants and leaders", async () => {
  const reviewId = "meeting-review-access-test";
  db.prepare(`
    INSERT INTO adversarial_reviews
      (id, title, category, case_side, opposing_side, primary_user_id, lead_reviewer_id,
       source_type, source_id, created_by, created_at)
    VALUES (?, 'Review access test', 'Dân sự', 'Nguyên đơn', 'Bị đơn', ?, ?,
       'meeting', ?, ?, ?)
  `).run(reviewId, staff.id, attendee.id, reviewId, staff.id, new Date().toISOString());
  db.prepare("INSERT INTO adversarial_review_cases (review_id, case_id) VALUES (?, ?)")
    .run(reviewId, caseId);

  const unauthorizedRead = await fetch(`${baseUrl}/api/meetings/reviews/${reviewId}`, {
    headers: { authorization: `Bearer ${outsider.token}` },
  });
  assert.equal(unauthorizedRead.status, 403);

  const participantRead = await fetch(`${baseUrl}/api/meetings/reviews/${reviewId}`, {
    headers: { authorization: `Bearer ${attendee.token}` },
  });
  assert.equal(participantRead.status, 200);

  const submission = await fetch(`${baseUrl}/api/meetings/reviews/${reviewId}/submit`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${attendee.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ decision: "APPROVED", feedback: "Đã hoàn thành phản biện." }),
  });
  assert.equal(submission.status, 200);

  const unauthorizedDecision = await fetch(`${baseUrl}/api/meetings/reviews/${reviewId}/decision`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${staff.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ decision: "APPROVED" }),
  });
  assert.equal(unauthorizedDecision.status, 403);

  const approval = await fetch(`${baseUrl}/api/meetings/reviews/${reviewId}/decision`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${admin.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ decision: "APPROVED" }),
  });
  assert.equal(approval.status, 200);
  assert.equal(
    (db.prepare("SELECT status FROM adversarial_reviews WHERE id = ?").get(reviewId) as { status: string }).status,
    "APPROVED",
  );
});

test("review candidate groups use the current user schema and exclude locked internal users", async () => {
  const lockedUser = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, locked_until)
    VALUES ('meeting-test-locked-reviewer', 'unused-test-hash', 'Locked reviewer', 'specialist', 'INTERNAL', ?)
  `).run(new Date(Date.now() + 60_000).toISOString());
  const expiredLockUser = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, locked_until)
    VALUES ('meeting-test-expired-lock-reviewer', 'unused-test-hash', 'Available reviewer', 'specialist', 'INTERNAL', ?)
  `).run(new Date(Date.now() - 60_000).toISOString());
  const response = await fetch(`${baseUrl}/api/meetings/reviews/candidate-groups`, {
    headers: { authorization: `Bearer ${staff.token}` },
  });
  const body = await response.json() as {
    groups: string[];
    candidates: Array<{ id: number; accountType: string }>;
  };

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body.groups));
  assert.ok(body.candidates.some(candidate => candidate.id === admin.id));
  assert.ok(body.candidates.some(candidate => candidate.id === attendee.id));
  assert.ok(body.candidates.some(candidate => candidate.id === Number(expiredLockUser.lastInsertRowid)));
  assert.ok(body.candidates.every(candidate => candidate.id !== Number(lockedUser.lastInsertRowid)));
  assert.ok(body.candidates.every(candidate => candidate.accountType === "INTERNAL"));
  assert.ok(body.candidates.every(candidate => candidate.id !== staff.id && candidate.id !== customer.id));
});

test("adversarial review creation cannot attach a case outside the requester's scope", async () => {
  db.prepare("UPDATE role_permissions SET viewAllRecords = 0, viewPersonalRecords = 1 WHERE role = 'specialist'").run();
  const response = await fetch(`${baseUrl}/api/meetings/reviews/prepare`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${outsider.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      category: "Dân sự",
      caseIds: [caseId],
      primaryUserId: staff.id,
      supportCount: 0,
      sourceType: "meeting",
      sourceId: "scope-test",
      title: "Không được gắn hồ sơ ngoài phạm vi",
    }),
  });

  assert.equal(response.status, 403);
  assert.equal(
    Number((db.prepare("SELECT COUNT(*) AS count FROM adversarial_reviews WHERE source_id = 'scope-test'").get() as { count: number }).count),
    0,
  );
});
