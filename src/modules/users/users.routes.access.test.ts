import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-user-access-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [
  { default: db },
  { default: usersRouter },
  { filterGlobalSearchRecords, searchLegacyCases, searchLegacyFiles },
  { SystemDataAccess },
  { AuthService },
] = await Promise.all([
  import("../../db/database"),
  import("./users.routes"),
  import("../system/globalSearchAccess"),
  import("../../system/data-access/SystemDataAccess"),
  import("../auth/auth.service"),
]);

type TestUser = {
  id: number;
  username: string;
  name: string;
  role: string;
  sessionId: string;
  token: string;
};

function createUser(username: string, role: string, accountType: string, name = username, phone = ""): TestUser {
  const result = db.prepare(`
    INSERT INTO users (username, password, name, role, account_type, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(username, "unused-test-hash", name, role, accountType, phone);
  const id = Number(result.lastInsertRowid);
  const sessionId = randomUUID();
  assert.equal(AuthService.claimLoginSession(id, sessionId, testNow() + 60_000), true);
  const token = AuthService.generateJwtToken({ id, username, name, role, phone, account_type: accountType }, sessionId);
  return { id, username, name, role, sessionId, token };
}

const customerA = createUser("access-test-customer-a", "client", "CUSTOMER", "Shared Access Test Client", "0900000011");
const customerB = createUser("access-test-customer-b", "client", "CUSTOMER", "Shared Access Test Client", "0900000022");
const externalAdmin = createUser("access-test-external-admin", "admin", "CUSTOMER");
const admin = createUser("access-test-admin", "admin", "INTERNAL");

db.prepare("INSERT INTO employees (id, name, position, salary, dependents) VALUES (?, ?, ?, ?, ?)")
  .run("access-test-employee", "Access Test Employee", "Luật sư", 42_000_000, 0);
db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
  .run("access-test-case-a", "Customer A confidential matter", String(customerA.id), 11_000_000);
db.prepare("INSERT INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
  .run("access-test-case-b", "CUSTOMER_B_PRIVATE_SENTINEL", String(customerB.id), 22_000_000);
db.prepare("INSERT INTO files (id, case_id, filename, path) VALUES (?, ?, ?, ?)")
  .run("access-test-file-a", "access-test-case-a", "customer-a-private.pdf", "unused");
db.prepare("INSERT INTO files (id, case_id, filename, path) VALUES (?, ?, ?, ?)")
  .run("access-test-file-b", "access-test-case-b", "CUSTOMER_B_PRIVATE_FILE_SENTINEL.pdf", "unused");

SystemDataAccess.saveRecord({
  id: "access-test-erp-a",
  title: "Customer A authorized record",
  client: customerA.name,
  clientPhone: "0900000011",
  category: "Dân sự",
} as any);
SystemDataAccess.saveRecord({
  id: "access-test-erp-b",
  title: "CUSTOMER_B_PRIVATE_ERP_SENTINEL",
  client: customerB.name,
  clientPhone: "0900000022",
  category: "Dân sự",
} as any);
SystemDataAccess.saveRecord({
  id: "access-test-erp-ambiguous",
  title: "AMBIGUOUS_NAME_ONLY_ERP_SENTINEL",
  client: customerA.name,
  category: "Dân sự",
} as any);

const app = express();
app.use(express.json());
app.use("/api", usersRouter);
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

test("authenticated accounts can read the employee directory and salary fields", async () => {
  const anonymousResponse = await fetch(`${baseUrl}/api/employees`);
  assert.equal(anonymousResponse.status, 401);

  const response = await fetch(`${baseUrl}/api/employees`, {
    headers: { Authorization: `Bearer ${customerA.token}` },
  });

  assert.equal(response.status, 200);
  const employees = await response.json() as Array<{ id: string; salary: number }>;
  assert.equal(employees.length, 1);
  assert.equal(employees[0].salary, 42_000_000);
});

test("authorized user managers retain employee salary access", async () => {
  const response = await fetch(`${baseUrl}/api/employees`, {
    headers: { Authorization: `Bearer ${admin.token}` },
  });
  const employees = await response.json() as Array<{ id: string; salary: number }>;

  assert.equal(response.status, 200);
  assert.equal(employees.length, 1);
  assert.equal(employees[0].salary, 42_000_000);
});

test("external admin-role accounts cannot read other users' private profiles", async () => {
  const denied = await fetch(`${baseUrl}/api/users/${customerB.id}`, {
    headers: { Authorization: `Bearer ${externalAdmin.token}` },
  });
  assert.equal(denied.status, 403);

  const ownProfile = await fetch(`${baseUrl}/api/users/${customerA.id}`, {
    headers: { Authorization: `Bearer ${customerA.token}` },
  });
  assert.equal(ownProfile.status, 200);
});

test("changing a user's role revokes their active session and old token", async () => {
  const target = createUser("access-test-role-target", "director", "INTERNAL");

  const priorAccess = await fetch(`${baseUrl}/api/users/employees`, {
    headers: { Authorization: `Bearer ${target.token}` },
  });
  assert.equal(priorAccess.status, 200);

  const profileUpdateResponse = await fetch(`${baseUrl}/api/users/${target.id}`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${admin.token}`,
    },
    body: JSON.stringify({ name: "Updated Role Test User" }),
  });

  assert.equal(profileUpdateResponse.status, 200);
  assert.equal(AuthService.isLoginSessionActive(target.id, target.sessionId), true);

  const updateResponse = await fetch(`${baseUrl}/api/users/${target.id}`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${admin.token}`,
    },
    body: JSON.stringify({ role: "staff" }),
  });

  assert.equal(updateResponse.status, 200);
  assert.equal(AuthService.isLoginSessionActive(target.id, target.sessionId), false);
  const staleTokenAccess = await fetch(`${baseUrl}/api/users/employees`, {
    headers: { Authorization: `Bearer ${target.token}` },
  });
  assert.equal(staleTokenAccess.status, 401);
});

test("legacy case search returns only the authenticated customer's records", () => {
  const cases = searchLegacyCases("%%%", String(customerA.id));

  assert.deepEqual(cases.map((caseRecord: { id: string }) => caseRecord.id), ["access-test-case-a"]);
  assert.equal(JSON.stringify(cases).includes("CUSTOMER_B_PRIVATE_SENTINEL"), false);
});

test("global ERP search follows account-scoped record authorization", () => {
  const records = SystemDataAccess.getAllRecords();
  const scopedRecords = filterGlobalSearchRecords(records, {
    id: customerA.id,
    username: customerA.username,
    name: customerA.name,
    phone: "0900000011",
    role: customerA.role,
    account_type: "CUSTOMER",
  });

  assert.deepEqual(scopedRecords.map((record: { id: string }) => record.id), ["access-test-erp-a"]);
  assert.equal(JSON.stringify(scopedRecords).includes("CUSTOMER_B_PRIVATE_ERP_SENTINEL"), false);
  assert.equal(JSON.stringify(scopedRecords).includes("AMBIGUOUS_NAME_ONLY_ERP_SENTINEL"), false);
});

test("legacy file search exposes only files attached to the customer's cases", () => {
  const files = searchLegacyFiles("%%%", String(customerA.id));

  assert.deepEqual(files.map((file: { id: string }) => file.id), ["access-test-file-a"]);
  assert.equal(JSON.stringify(files).includes("CUSTOMER_B_PRIVATE_FILE_SENTINEL"), false);
});

test("internal legacy case search retains organization-wide results", () => {
  const cases = searchLegacyCases("%%%");

  assert.deepEqual(
    cases.map((caseRecord: { id: string }) => caseRecord.id).sort(),
    ["access-test-case-a", "access-test-case-b"],
  );
});

test("internal legacy file search retains organization-wide results", () => {
  const files = searchLegacyFiles("%%%");

  assert.deepEqual(
    files.map((file: { id: string }) => file.id).sort(),
    ["access-test-file-a", "access-test-file-b"],
  );
});
