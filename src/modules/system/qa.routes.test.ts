import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-qa-http-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: qaRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./qa.routes"),
  import("../auth/auth.service"),
]);

const employeeA = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("qa-test-employee-a", "unused", "QA Test Employee A", "consultant").lastInsertRowid);
const employeeB = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("qa-test-employee-b", "unused", "QA Test Employee B", "consultant").lastInsertRowid);
const reviewer = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("qa-test-reviewer", "unused", "QA Test Reviewer", "prosecutor").lastInsertRowid);

db.prepare(`
  INSERT INTO quality_assurance_evaluations (id, staff_user_id, staff_name, score, audited_at)
  VALUES (?, ?, ?, ?, ?)
`).run("qa-test-a", String(employeeA), "QA Test Employee A", "A", "2026-01-01T00:00:00.000Z");
db.prepare(`
  INSERT INTO quality_assurance_evaluations (id, staff_user_id, staff_name, score, audited_at)
  VALUES (?, ?, ?, ?, ?)
`).run("qa-test-b", String(employeeB), "QA Test Employee B", "B", "2026-01-02T00:00:00.000Z");

const app = express();
app.use(express.json());
app.use(qaRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const testSessionIds = new Map<number, string>();
function authHeader(userId: number, username: string, role: string) {
  let sessionId = testSessionIds.get(userId);
  if (!sessionId) {
    sessionId = `qa-test-session-${userId}`;
    if (!AuthService.claimLoginSession(userId, sessionId, Date.now() + 60 * 60 * 1000)) {
      throw new Error("Unable to create isolated QA test login session.");
    }
    testSessionIds.set(userId, sessionId);
  }
  const token = AuthService.generateJwtToken({ id: userId, username, name: username, role }, sessionId);
  return { Authorization: `Bearer ${token}` };
}

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("employees can only read their evaluations even when they request another staff name", async () => {
  const response = await fetch(`${baseUrl}/qa-evaluations?staffName=QA%20Test%20Employee%20B`, {
    headers: authHeader(employeeA, "qa-test-employee-a", "admin"),
  });
  const result = await response.json() as { success: boolean; data: Array<{ id: string }> };

  assert.equal(response.status, 200);
  assert.deepEqual(result.data.map((evaluation) => evaluation.id), ["qa-test-a"]);
});

test("a forged reviewer role cannot write an evaluation", async () => {
  const response = await fetch(`${baseUrl}/qa-evaluation`, {
    method: "POST",
    headers: { ...authHeader(employeeA, "qa-test-employee-a", "admin"), "Content-Type": "application/json" },
    body: JSON.stringify({ id: "qa-forged", staff_name: "QA Test Employee A", score: "A" }),
  });

  assert.equal(response.status, 403);
  assert.equal(db.prepare("SELECT id FROM quality_assurance_evaluations WHERE id = ?").get("qa-forged"), undefined);
});

test("a QC reviewer can write evaluations linked to a unique employee ID", async () => {
  const response = await fetch(`${baseUrl}/qa-evaluation`, {
    method: "POST",
    headers: { ...authHeader(reviewer, "qa-test-reviewer", "prosecutor"), "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "qa-created",
      staff_name: "QA Test Employee B",
      score: "A",
      has_violation: false,
      violated_keywords: [],
    }),
  });
  const evaluation = db.prepare(`
    SELECT staff_user_id, staff_name FROM quality_assurance_evaluations WHERE id = ?
  `).get("qa-created") as { staff_user_id: string; staff_name: string };

  assert.equal(response.status, 200);
  assert.equal(evaluation.staff_user_id, String(employeeB));
  assert.equal(evaluation.staff_name, "QA Test Employee B");
});

test("QC writes fail closed when a staff name is ambiguous", async () => {
  db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, ?, ?, ?, 'INTERNAL')
  `).run("qa-test-duplicate", "unused", "QA Test Employee B", "consultant");
  const response = await fetch(`${baseUrl}/qa-evaluation`, {
    method: "POST",
    headers: { ...authHeader(reviewer, "qa-test-reviewer", "prosecutor"), "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "qa-ambiguous",
      staff_name: "QA Test Employee B",
      score: "A",
    }),
  });

  assert.equal(response.status, 422);
  assert.equal(db.prepare("SELECT id FROM quality_assurance_evaluations WHERE id = ?").get("qa-ambiguous"), undefined);
});

test("QC reviewers can read all employee evaluations", async () => {
  const response = await fetch(`${baseUrl}/qa-evaluations`, {
    headers: authHeader(reviewer, "qa-test-reviewer", "prosecutor"),
  });
  const result = await response.json() as { success: boolean; data: Array<{ id: string }> };

  assert.equal(response.status, 200);
  assert.deepEqual(
    new Set(result.data.map((evaluation) => evaluation.id)),
    new Set(["qa-test-a", "qa-test-b", "qa-created"]),
  );
});
