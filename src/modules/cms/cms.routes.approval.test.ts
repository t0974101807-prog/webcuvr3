import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import os from "node:os";
import path from "node:path";
import { encodeCursor } from "../../utils/cursor";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-cms-approval-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: cmsRouter }, { config }] = await Promise.all([
  import("../../db/database"),
  import("./cms.routes"),
  import("../../config/env"),
]);
(db as any).isSyncingFromFirestore = true;

function createAuthToken(username: string, name: string, role: string, accountType = "INTERNAL") {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type)
    VALUES (?, 'unused-test-hash', ?, ?, ?)
  `).run(username, name, role, accountType);
  const id = Number(result.lastInsertRowid);
  const sid = randomBytes(16).toString("hex");
  db.prepare("INSERT INTO account_login_sessions (user_id, session_id, expires_at) VALUES (?, ?, ?)")
    .run(id, sid, testNow() + 60_000);
  return jwt.sign({ id, username, name, role, account_type: accountType, sid }, config.SESSION_SECRET);
}

const adminToken = createAuthToken("staging-cms-admin", "Staging CMS Admin", "admin");
const editorToken = createAuthToken("staging-cms-editor", "Staging CMS Editor", "editor");
const managerToken = createAuthToken("staging-cms-manager", "Staging CMS Manager", "manager");
const externalAdminToken = createAuthToken("staging-cms-external-admin", "Staging CMS External Admin", "admin", "CUSTOMER");
const managerId = (db.prepare("SELECT id FROM users WHERE username = ?").get("staging-cms-manager") as { id: number }).id;
const externalAdminId = (db.prepare("SELECT id FROM users WHERE username = ?").get("staging-cms-external-admin") as { id: number }).id;
const otherEmployeeId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES ('staging-cms-other-employee', 'unused-test-hash', 'Staging CMS Other Employee', 'lawyer', 'INTERNAL')
`).run().lastInsertRowid);
db.prepare("INSERT INTO attendance (user_id, staff_name, date, status) VALUES (?, ?, ?, ?)")
  .run(managerId, "Staging CMS Manager", "2026-11-03", "present");
db.prepare("INSERT INTO attendance (user_id, staff_name, date, status) VALUES (?, ?, ?, ?)")
  .run(otherEmployeeId, "Staging CMS Other Employee", "2026-11-03", "present");
db.prepare("INSERT OR REPLACE INTO role_permissions (role, manageWeb) VALUES ('editor', 1)").run();

const app = express();
app.use(express.json());
app.use((req: any, _res: any, next: () => void) => {
  if (req.get("x-test-session") === "revoked") {
    req.session = { user: { id: 999, role: "admin" } };
    req.sessionID = "revoked-cms-session";
  }
  next();
});
app.use("/api", cmsRouter);
app.use("/api/cms", cmsRouter);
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

async function assertUnapprovedContentIsHidden(route: string, seed: () => void, label: string) {
  const marker = `CMS_APPROVAL_SENTINEL_${label}`;
  seed();
  const response = await fetch(`${baseUrl}/api/${route}`);
  const rows = await response.json();

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(rows), `${route} should return a public content list`);
  assert.equal(JSON.stringify(rows).includes(marker), false, `${route} exposed unapproved content`);
}

test("public services list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("services", () => {
    db.prepare("INSERT INTO services (title, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_services");
  }, "services");
});

test("revoked session cookies fall back to public approved services", async () => {
  const marker = "CMS_REVOKED_SESSION_DRAFT";
  db.prepare("INSERT INTO services (title, is_approved) VALUES (?, 0)").run(marker);
  const response = await fetch(`${baseUrl}/api/services`, {
    headers: { "x-test-session": "revoked" },
  });

  test("attendance reads honor internal account type and employee scope", async () => {
    const ownResponse = await fetch(`${baseUrl}/api/attendance`, {
      headers: { authorization: `Bearer ${managerToken}` },
    });
    const ownRows = await ownResponse.json() as Array<{ user_id: number; staff_name: string }>;
    assert.equal(ownResponse.status, 200);
    assert.deepEqual(ownRows.map(row => row.user_id), [managerId]);

    const otherResponse = await fetch(`${baseUrl}/api/attendance?userId=${otherEmployeeId}`, {
      headers: { authorization: `Bearer ${managerToken}` },
    });
    assert.equal(otherResponse.status, 403);

    const externalResponse = await fetch(`${baseUrl}/api/attendance`, {
      headers: { authorization: `Bearer ${externalAdminToken}` },
    });
    assert.equal(externalResponse.status, 403);
  });
  const rows = await response.json();

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(rows));
  assert.equal(JSON.stringify(rows).includes(marker), false);
});

test("authorized CMS reviewers can still see pending services", async () => {
  db.prepare("INSERT INTO services (title, is_approved) VALUES (?, 0)").run("CMS_PENDING_REVIEW_SENTINEL");
  const response = await fetch(`${baseUrl}/api/services`, { headers: { authorization: `Bearer ${adminToken}` } });
  const rows = await response.json();

  assert.equal(response.status, 200);
  assert.ok(rows.some((row: { title: string }) => row.title === "CMS_PENDING_REVIEW_SENTINEL"));
});

test("public news list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("news", () => {
    db.prepare("INSERT INTO news (title, date, is_approved) VALUES (?, ?, 0)").run("CMS_APPROVAL_SENTINEL_news", "2026-10-10");
  }, "news");
});

test("public legal forms list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("legal-forms", () => {
    db.prepare("INSERT INTO legal_forms (title, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_legal_forms");
  }, "legal_forms");
});

test("public judgments list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("judgments", () => {
    db.prepare("INSERT INTO judgments (title, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_judgments");
  }, "judgments");
});

test("public precedents list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("precedents", () => {
    db.prepare("INSERT INTO precedents (title, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_precedents");
  }, "precedents");
});

test("public precedents cursor pagination keeps approval filtering valid", async () => {
  db.prepare("INSERT INTO precedents (title, approved_date, is_approved) VALUES (?, ?, 1)")
    .run("CMS_APPROVED_PRECEDENT_CURSOR", "2026-10-10");
  const cursor = encodeCursor({ approvedDate: "9999-12-31", id: 999999 });
  const response = await fetch(`${baseUrl}/api/precedents?limit=10&cursor=${encodeURIComponent(cursor)}`);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.ok(result.data.some((row: { title: string }) => row.title === "CMS_APPROVED_PRECEDENT_CURSOR"));
  assert.equal(JSON.stringify(result.data).includes("CMS_APPROVAL_SENTINEL_precedents"), false);
});

test("public testimonials list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("testimonials", () => {
    db.prepare("INSERT INTO testimonials (name, content, is_approved) VALUES (?, ?, 0)").run("CMS_APPROVAL_SENTINEL_testimonials", "pending");
  }, "testimonials");
});

test("public land prices list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("land-prices", () => {
    db.prepare("INSERT INTO land_prices (province_name, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_land_prices");
  }, "land_prices");
});

test("public subdivision limits list excludes unapproved entries", async () => {
  await assertUnapprovedContentIsHidden("subdivision-limits", () => {
    db.prepare("INSERT INTO subdivision_limits (province_name, is_approved) VALUES (?, 0)").run("CMS_APPROVAL_SENTINEL_subdivision_limits");
  }, "subdivision_limits");
});

test("land-document AI query requires authentication across CMS mounts", async () => {
  const body = JSON.stringify({ province_name: "CMS_EMPTY_TEST_PROVINCE", query: "Có tài liệu nào không?" });
  for (const route of ["query-land-document", "cms/query-land-document"]) {
    const anonymous = await fetch(`${baseUrl}/api/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(anonymous.status, 401, `${route} must reject anonymous requests`);

    const authenticated = await fetch(`${baseUrl}/api/${route}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${externalAdminToken}`,
        "content-type": "application/json",
      },
      body,
    });
    assert.equal(authenticated.status, 200, `${route} must allow authenticated users`);
    assert.equal((await authenticated.json()).success, true);
  }
});

test("CMS draft creation, approval, and publication flow is end-to-end", async () => {
  const title = "CMS_STAGING_APPROVAL_FLOW";
  const createResponse = await fetch(`${baseUrl}/api/news`, {
    method: "POST",
    headers: { authorization: `Bearer ${editorToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      title,
      description: "Staging-only CMS approval test",
      content: "No client or production data.",
      created_at: "2026-10-10",
      category: "Staging",
    }),
  });
  assert.equal(createResponse.status, 200);
  const created = db.prepare("SELECT id, is_approved FROM news WHERE title = ?").get(title) as {
    id: number;
    is_approved: number;
  };
  assert.equal(created.is_approved, 0, "editor-created content must require approval");

  const publicDraftResponse = await fetch(`${baseUrl}/api/news`);
  const publicDrafts = await publicDraftResponse.json();
  assert.equal(JSON.stringify(publicDrafts).includes(title), false);

  const reviewerDraftResponse = await fetch(`${baseUrl}/api/news`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  const reviewerDrafts = await reviewerDraftResponse.json();
  assert.equal(reviewerDrafts.find((item: { id: number }) => item.id === created.id)?.is_approved, 0);

  const pendingResponse = await fetch(`${baseUrl}/api/cms/pending-approvals`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  const pending = await pendingResponse.json();
  assert.ok(pending.some((item: { id: number; contentType: string }) => item.id === created.id && item.contentType === "news"));

  const approveResponse = await fetch(`${baseUrl}/api/cms/approve-content`, {
    method: "POST",
    headers: { authorization: `Bearer ${adminToken}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "news", id: created.id }),
  });
  assert.equal(approveResponse.status, 200);

  const publicPublishedResponse = await fetch(`${baseUrl}/api/news`);
  const publicPublished = await publicPublishedResponse.json();
  const publishedItem = publicPublished.find((item: { id: number }) => item.id === created.id);
  assert.equal(publishedItem?.title, title);
  assert.equal(publishedItem?.is_approved, 1);

  const updateResponse = await fetch(`${baseUrl}/api/news/${created.id}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${editorToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      title: `${title}_EDITED`,
      description: "Updated staging draft",
      content: "Updated staging-only content.",
      created_at: "2026-10-10",
      category: "Staging",
    }),
  });
  assert.equal(updateResponse.status, 200);
  const edited = db.prepare("SELECT is_approved FROM news WHERE id = ?").get(created.id) as { is_approved: number };
  assert.equal(edited.is_approved, 0, "editor edits must return published content to pending approval");
  const publicEditedDrafts = await (await fetch(`${baseUrl}/api/news`)).json();
  assert.equal(JSON.stringify(publicEditedDrafts).includes(`${title}_EDITED`), false);

  const reapproveResponse = await fetch(`${baseUrl}/api/cms/approve-content`, {
    method: "POST",
    headers: { authorization: `Bearer ${adminToken}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "news", id: created.id }),
  });
  assert.equal(reapproveResponse.status, 200);
  const publicReapproved = await (await fetch(`${baseUrl}/api/news`)).json();
  assert.equal(JSON.stringify(publicReapproved).includes(`${title}_EDITED`), true);

  const deleteResponse = await fetch(`${baseUrl}/api/news/${created.id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${editorToken}` },
  });
  assert.equal(deleteResponse.status, 200);
  assert.equal(db.prepare("SELECT 1 FROM news WHERE id = ?").get(created.id), undefined);
});
