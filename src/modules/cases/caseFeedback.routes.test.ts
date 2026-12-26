import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-case-feedback-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.GEMINI_API_KEY = "";
process.env.AI_ENABLED = "true";
process.env.AI_SECRETS_ENCRYPTION_KEY = "c".repeat(64);

const [{ default: db }, { default: feedbackRoutes }, { default: documentsRoutes }, { AuthService }, { SystemDataAccess }] = await Promise.all([
  import("../../db/database"),
  import("./caseFeedback.routes"),
  import("../documents/documents.routes"),
  import("../auth/auth.service"),
  import("../../system/data-access/SystemDataAccess"),
]);

const users = new Map<string, { id: number; name: string; role: string; accountType: string }>();
for (const [key, name, role, accountType] of [
  ["primary", "Primary Lawyer", "consultant", "INTERNAL"],
  ["staff", "Reviewing Staff", "consultant", "INTERNAL"],
  ["external", "External Client", "consultant", "CUSTOMER"],
] as const) {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused', ?, ?, ?)
  `).run(`case-feedback-${key}`, name, role, accountType);
  users.set(key, { id: Number(result.lastInsertRowid), name, role, accountType });
}
db.prepare(`
  INSERT OR REPLACE INTO role_permissions (role, viewAllRecords, viewPersonalRecords)
  VALUES ('consultant', 0, 0)
`).run();

SystemDataAccess.saveRecord({
  id: "feedback-case-1",
  title: "Case feedback test",
  mainAssignee: "Primary Lawyer",
  status: "Đang xử lý",
  progressSteps: [{ id: 1, label: "Nghiên cứu", weight: 100, completed: false }],
} as any);
const caseFilePath = path.join(isolatedRoot, "case-evidence.txt");
writeFileSync(caseFilePath, "Private case file becomes visible to internal staff only while collaboration is open.");
db.prepare("INSERT INTO files (id, case_id, filename, path, is_deleted) VALUES (?, ?, ?, ?, 0)")
  .run("feedback-case-file", "feedback-case-1", "case-evidence.txt", caseFilePath);

const app = express();
app.use(express.json());
app.use(feedbackRoutes);
app.use(documentsRoutes);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

function authHeader(key: "primary" | "staff" | "external") {
  const user = users.get(key)!;
  const sessionId = `case-feedback-session-${user.id}`;
  if (!AuthService.isLoginSessionActive(user.id, sessionId)) {
    assert.equal(AuthService.claimLoginSession(user.id, sessionId, testNow() + 60 * 60 * 1000), true);
  }
  const token = AuthService.generateJwtToken({
    id: user.id,
    username: `case-feedback-${key}`,
    name: user.name,
    role: user.role,
    account_type: user.accountType,
  }, sessionId);
  return { Authorization: `Bearer ${token}` };
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("primary lawyer controls portal, staff submit feedback, external accounts stay denied, and manual reward is recorded", async () => {
  const path = `${baseUrl}/cases/feedback-case-1`;
  const privateView = await fetch(`${path}/collaboration`, { headers: authHeader("staff") });
  assert.equal(privateView.status, 403);
  const privateFiles = await fetch(`${baseUrl}/files/feedback-case-1`, { headers: authHeader("staff") });
  assert.equal(privateFiles.status, 403);

  const nonPrimaryOpen = await fetch(`${path}/collaboration`, {
    method: "PUT",
    headers: { ...authHeader("staff"), "Content-Type": "application/json" },
    body: JSON.stringify({ isOpen: true }),
  });
  assert.equal(nonPrimaryOpen.status, 403);

  const opened = await fetch(`${path}/collaboration`, {
    method: "PUT",
    headers: { ...authHeader("primary"), "Content-Type": "application/json" },
    body: JSON.stringify({ isOpen: true }),
  });
  assert.equal(opened.status, 200);

  const staffView = await fetch(`${path}/collaboration`, { headers: authHeader("staff") });
  assert.equal(staffView.status, 200);
  const collaboration = await staffView.json();
  assert.equal(collaboration.isOpen, true);
  assert.equal(collaboration.portal.openedByName, "Primary Lawyer");
  const staffFiles = await fetch(`${baseUrl}/files/feedback-case-1`, { headers: authHeader("staff") });
  assert.equal(staffFiles.status, 200);
  assert.equal((await staffFiles.json())[0].filename, "case-evidence.txt");
  const staffDownload = await fetch(`${baseUrl}/files/download/feedback-case-file`, { headers: authHeader("staff") });
  assert.equal(staffDownload.status, 200);
  assert.match(await staffDownload.text(), /Private case file becomes visible/);

  const externalView = await fetch(`${path}/collaboration`, { headers: authHeader("external") });
  assert.equal(externalView.status, 403);
  const externalFiles = await fetch(`${baseUrl}/files/feedback-case-1`, { headers: authHeader("external") });
  assert.equal(externalFiles.status, 403);

  const submitted = await fetch(`${path}/feedback`, {
    method: "POST",
    headers: { ...authHeader("staff"), "Content-Type": "application/json" },
    body: JSON.stringify({ content: "Đề xuất bổ sung lập luận từ tài liệu chứng cứ." }),
  });
  assert.equal(submitted.status, 201);
  const feedback = await submitted.json();

  const prematureReward = await fetch(`${path}/feedback/${feedback.id}`, {
    method: "PATCH",
    headers: { ...authHeader("primary"), "Content-Type": "application/json" },
    body: JSON.stringify({ isUsed: true, rewardAmount: 50_000 }),
  });
  assert.equal(prematureReward.status, 409);

  SystemDataAccess.saveRecord({
    id: "feedback-case-1",
    title: "Case feedback test",
    mainAssignee: "Primary Lawyer",
    status: "Hoàn thành",
    progressSteps: [{ id: 1, label: "Nghiên cứu", weight: 100, completed: true }],
  } as any);

  const rewarded = await fetch(`${path}/feedback/${feedback.id}`, {
    method: "PATCH",
    headers: { ...authHeader("primary"), "Content-Type": "application/json" },
    body: JSON.stringify({ isUsed: true, rewardAmount: 50_000 }),
  });
  assert.equal(rewarded.status, 200);
  const result = await rewarded.json();
  assert.equal(result.feedback.isUsed, 1);
  assert.equal(result.feedback.rewardAmount, 50_000);
  const auditedFeedback = await fetch(`${path}/collaboration`, { headers: authHeader("primary") });
  const audited = (await auditedFeedback.json()).feedback[0];
  assert.equal(audited.usedByName, "Primary Lawyer");
  assert.equal(audited.rewardedByName, "Primary Lawyer");
  assert.ok(audited.usedAt);
  assert.ok(audited.rewardedAt);

  const closed = await fetch(`${path}/collaboration`, {
    method: "PUT",
    headers: { ...authHeader("primary"), "Content-Type": "application/json" },
    body: JSON.stringify({ isOpen: false }),
  });
  assert.equal(closed.status, 200);
  const closedStaffView = await fetch(`${path}/collaboration`, { headers: authHeader("staff") });
  assert.equal(closedStaffView.status, 403);
  const closedStaffFiles = await fetch(`${baseUrl}/files/feedback-case-1`, { headers: authHeader("staff") });
  assert.equal(closedStaffFiles.status, 403);
});
