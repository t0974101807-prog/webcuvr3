import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";
import bcrypt from "bcrypt";

// Tạo vùng dữ liệu độc lập. Không sử dụng DB của dự án.
const originalCwd = process.cwd();
const isolatedRoot = mkdtempSync(
  path.join(os.tmpdir(), "legal-os-simulat-mail-center-"),
);

// Giữ nguyên cwd của dự án; chỉ lưu DB trong isolatedRoot.
process.env.NODE_ENV = "test";
process.env.APP_MODE = "simulation";
process.env.SIMULATION_DATA_DIR = isolatedRoot;
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.AI_SECRETS_ENCRYPTION_KEY = randomBytes(32).toString("hex");
process.env.SESSION_SECRET = randomBytes(48).toString("hex");

const [
  { default: db },
  { default: mailCenterRoutes },
  { AuthService },
  { isEncryptedSecret },
  { config },
] = await Promise.all([
  import("../../db/database"),
  import("./mailCenter.routes"),
  import("../auth/auth.service"),
  import("../../services/secretEncryption"),
  import("../../config/env"),
]);

assert.equal(config.APP_MODE, "simulation");

type Identity = {
  id: number;
  username: string;
  token: string;
  sessionId: string;
};

const identities: Identity[] = [];
let sharedFixturePasswordHash: string | undefined;

function createUser(
  role: string,
  accountType = "INTERNAL",
): Identity {
  const username = `mail-test-${randomUUID()}`;
  const password = "SecureTestPassword#42";

  sharedFixturePasswordHash ??= bcrypt.hashSync(password, 4);

  const row = db.prepare(`
    INSERT INTO users (
      username, password, name, role, email, phone,
      account_type, known_devices
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    username,
    sharedFixturePasswordHash,
    username,
    role,
    `${username}@example.test`,
    `${testNow()}`,
    accountType,
    JSON.stringify(["mail-center-test-device"]),
  );

  const id = Number(row.lastInsertRowid);
  const sessionId = randomUUID();

  assert.equal(
    AuthService.claimLoginSession(id, sessionId, testNow() + 60_000),
    true,
  );

  const token = AuthService.generateJwtToken({
    id,
    username,
    name: username,
    role,
    account_type: accountType,
  }, sessionId);

  const identity = { id, username, token, sessionId };
  identities.push(identity);
  return identity;
}

function mailboxPayload(
  mailboxType: "individual" | "shared",
  email: string,
) {
  return {
    name: `Test ${mailboxType}`,
    email,
    mailboxType,
    smtpHost: "smtp.example.test",
    smtpPort: 587,
    smtpSecure: true,
    smtpUser: email,
    smtpPassword: "test-smtp-secret",
    imapHost: "imap.example.test",
    imapPort: 993,
    imapSecure: true,
    imapUser: email,
    imapPassword: "test-imap-secret",
  };
}

const app = express();
app.use(express.json());

// JWT vẫn được xác thực bằng middleware thật.
// Session object chỉ cung cấp vùng lưu user cho auth middleware.
app.use((req: any, _res, next) => {
  req.sessionID = randomUUID();
  req.session = {};
  next();
});

app.use("/api/system/mail", mailCenterRoutes);

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");

const address = server.address();
if (!address || typeof address === "string") {
  throw new Error("Không thể khởi động HTTP test server.");
}

const baseUrl = `http://127.0.0.1:${address.port}`;

async function api(
  route: string,
  identity?: Identity,
  options: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(options.headers);

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (identity) {
    headers.set("Authorization", `Bearer ${identity.token}`);
  }

  return fetch(`${baseUrl}/api/system/mail${route}`, {
    ...options,
    headers,
  });
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

after(async () => {
  for (const identity of identities) {
    try {
      AuthService.releaseLoginSession(identity.id, identity.sessionId);
    } catch {
      // Không để lỗi dọn phiên che khuất kết quả kiểm thử.
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });

  db.close();
  process.chdir(originalCwd);
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("Mail Center: HTTP authorization, secret protection and simulation isolation", async (t) => {
  const admin = createUser("admin");
  const owner = createUser("staff");
  const member = createUser("staff");
  const outsider = createUser("staff");
  const customer = createUser("customer", "CUSTOMER");

  db.prepare(`
    INSERT OR REPLACE INTO role_permissions (role, manageUsers)
    VALUES ('staff', 0)
  `).run();

  await t.test("Rejects unauthenticated and CUSTOMER accounts", async () => {
    const anonymous = await api("/accounts");
    assert.equal(anonymous.status, 401);

    const customerResponse = await api("/accounts", customer);
    assert.equal(customerResponse.status, 403);
  });

  await t.test("Rejects shared mailbox creation without manageUsers", async () => {
    const response = await api("/accounts", owner, {
      method: "POST",
      body: jsonBody(mailboxPayload(
        "shared",
        `shared-denied-${randomUUID()}@example.test`,
      )),
    });

    assert.equal(response.status, 403);
  });

  let individualAccountId = "";

  await t.test("Creates an individual mailbox and protects SMTP/IMAP secrets", async () => {
    const smtpPassword = "test-smtp-secret";
    const imapPassword = "test-imap-secret";

    const response = await api("/accounts", owner, {
      method: "POST",
      body: jsonBody(mailboxPayload(
        "individual",
        `individual-${randomUUID()}@example.test`,
      )),
    });

    assert.equal(response.status, 201);

    const body = await response.json() as any;
    assert.equal(body.success, true);

    const account = body.data;
    individualAccountId = account.id;

    assert.equal(account.mailboxType, "individual");
    assert.equal(account.ownerUserId, owner.id);
    assert.equal(account.hasSmtpPassword, true);
    assert.equal(account.hasImapPassword, true);

    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes(smtpPassword), false);
    assert.equal(serialized.includes(imapPassword), false);
    assert.equal("smtpPassword" in account, false);
    assert.equal("imapPassword" in account, false);

    const stored = db.prepare(`
      SELECT smtp_password, imap_password
      FROM mail_accounts
      WHERE id = ?
    `).get(individualAccountId) as {
      smtp_password: string;
      imap_password: string;
    };

    assert.ok(isEncryptedSecret(stored.smtp_password));
    assert.ok(isEncryptedSecret(stored.imap_password));
    assert.notEqual(stored.smtp_password, smtpPassword);
    assert.notEqual(stored.imap_password, imapPassword);
  });

  await t.test("Prevents another internal user from accessing an individual mailbox", async () => {
    const listResponse = await api("/accounts", outsider);
    assert.equal(listResponse.status, 200);

    const listBody = await listResponse.json() as any;
    assert.equal(
      listBody.data.some((account: any) => account.id === individualAccountId),
      false,
    );

    const logsResponse = await api(
      `/accounts/${individualAccountId}/logs`,
      outsider,
    );
    assert.equal(logsResponse.status, 403);

    const sendResponse = await api(
      `/accounts/${individualAccountId}/send`,
      outsider,
      {
        method: "POST",
        body: jsonBody({
          to: "recipient@example.test",
          subject: "Unauthorized test",
          text: "This message must not be sent.",
        }),
      },
    );
    assert.equal(sendResponse.status, 403);
  });

  let sharedAccountId = "";

  await t.test("Admin creates a shared mailbox and grants membership", async () => {
    const response = await api("/accounts", admin, {
      method: "POST",
      body: jsonBody({
        ...mailboxPayload(
          "shared",
          `shared-${randomUUID()}@example.test`,
        ),
        memberIds: [member.id],
      }),
    });

    assert.equal(response.status, 201);

    const body = await response.json() as any;
    assert.equal(body.success, true);

    sharedAccountId = body.data.id;
    assert.equal(body.data.mailboxType, "shared");
    assert.deepEqual(body.data.memberIds, [member.id]);

    const membership = db.prepare(`
      SELECT can_read, can_send
      FROM mail_account_members
      WHERE account_id = ? AND user_id = ?
    `).get(sharedAccountId, member.id) as {
      can_read: number;
      can_send: number;
    };

    assert.equal(membership.can_read, 1);
    assert.equal(membership.can_send, 1);
  });

  await t.test("Enforces shared mailbox read and send permissions", async () => {
    const memberList = await api("/accounts", member);
    assert.equal(memberList.status, 200);

    const memberBody = await memberList.json() as any;
    assert.ok(
      memberBody.data.some((account: any) => account.id === sharedAccountId),
    );

    db.prepare(`
      UPDATE mail_account_members
      SET can_read = 1, can_send = 0
      WHERE account_id = ? AND user_id = ?
    `).run(sharedAccountId, member.id);

    const updatedList = await api("/accounts", member);
    const updatedBody = await updatedList.json() as any;
    const visibleAccount = updatedBody.data.find(
      (account: any) => account.id === sharedAccountId,
    );

    assert.ok(visibleAccount);
    assert.equal(visibleAccount.canSend, false);

    const deniedSend = await api(
      `/accounts/${sharedAccountId}/send`,
      member,
      {
        method: "POST",
        body: jsonBody({
          to: "recipient@example.test",
          subject: "Permission test",
          text: "This message must not be sent.",
        }),
      },
    );

    assert.equal(deniedSend.status, 403);

    const deniedRead = await api(
      `/accounts/${sharedAccountId}/folders`,
      outsider,
    );
    assert.equal(deniedRead.status, 403);
  });

  await t.test("Allows authorized log reading without exposing credentials", async () => {
    db.prepare(`
      INSERT INTO mail_logs (
        id, account_id, actor_user_id, direction,
        recipients, subject, status, message_id, error, created_at
      )
      VALUES (?, ?, ?, 'outbound', ?, ?, 'sent', ?, '', ?)
    `).run(
      randomUUID(),
      sharedAccountId,
      admin.id,
      "recipient@example.test",
      "Simulation fixture",
      "fixture-message-id",
      new Date().toISOString(),
    );

    const response = await api(
      `/accounts/${sharedAccountId}/logs`,
      member,
    );

    assert.equal(response.status, 200);

    const body = await response.json() as any;
    assert.equal(body.success, true);
    assert.ok(body.data.length >= 1);

    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes("test-smtp-secret"), false);
    assert.equal(serialized.includes("test-imap-secret"), false);
  });

  await t.test("Blocks SMTP and IMAP connections in Simulation", async () => {
    const smtpTest = await api(
      `/accounts/${sharedAccountId}/test`,
      admin,
      {
        method: "POST",
        body: jsonBody({ protocol: "smtp" }),
      },
    );

    assert.equal(smtpTest.status, 503);
    const smtpBody = await smtpTest.json() as any;
    assert.equal(
      smtpBody.code,
      "EXTERNAL_MAIL_DISABLED_IN_SIMULATION",
    );

    const imapTest = await api(
      `/accounts/${sharedAccountId}/test`,
      admin,
      {
        method: "POST",
        body: jsonBody({ protocol: "imap" }),
      },
    );

    assert.equal(imapTest.status, 503);
    const imapBody = await imapTest.json() as any;
    assert.equal(
      imapBody.code,
      "EXTERNAL_MAIL_DISABLED_IN_SIMULATION",
    );

    const folders = await api(
      `/accounts/${sharedAccountId}/folders`,
      member,
    );

    assert.equal(folders.status, 503);
    const folderBody = await folders.json() as any;
    assert.equal(
      folderBody.code,
      "EXTERNAL_MAIL_DISABLED_IN_SIMULATION",
    );

    const send = await api(
      `/accounts/${individualAccountId}/send`,
      owner,
      {
        method: "POST",
        body: jsonBody({
          to: "recipient@example.test",
          subject: "Simulation must block this",
          text: "No external email should be sent.",
        }),
      },
    );

    assert.equal(send.status, 503);
    const sendBody = await send.json() as any;
    assert.equal(
      sendBody.code,
      "EXTERNAL_MAIL_DISABLED_IN_SIMULATION",
    );

    const outboundLogs = db.prepare(`
      SELECT COUNT(*) AS count
      FROM mail_logs
      WHERE direction = 'outbound'
    `).get() as { count: number };

    // Chỉ có log fixture được tạo ở test trước, không có log gửi giả.
    assert.equal(outboundLogs.count, 1);
  });

  await t.test("Restricts user directory and shared mailbox management", async () => {
    const deniedUsers = await api("/users", owner);
    assert.equal(deniedUsers.status, 403);

    const allowedUsers = await api("/users", admin);
    assert.equal(allowedUsers.status, 200);

    const deniedMembersUpdate = await api(
      `/accounts/${sharedAccountId}/members`,
      owner,
      {
        method: "PUT",
        body: jsonBody({ memberIds: [outsider.id] }),
      },
    );

    assert.equal(deniedMembersUpdate.status, 403);

    const allowedMembersUpdate = await api(
      `/accounts/${sharedAccountId}/members`,
      admin,
      {
        method: "PUT",
        body: jsonBody({ memberIds: [outsider.id] }),
      },
    );

    assert.equal(allowedMembersUpdate.status, 200);
  });
});
