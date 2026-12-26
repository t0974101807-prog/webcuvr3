import { Router } from "express";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";
import db from "../../db/database";
import { config } from "../../config/env";
import { auth, requirePermission } from "../../middleware/auth";
import { getAccountType } from "../../utils/accountType";
import { mapRoleToDb } from "../../utils/role";
import { decryptSecret, encryptSecret, isSecretEncryptionReady } from "../../services/secretEncryption";
import { validateMailAccountInput, validateMailRecipients, type MailAccountInput } from "./mailCenterValidation";

type MailAccountRow = {
  id: string;
  name: string;
  email: string;
  mailboxType: MailAccountInput["mailboxType"];
  owner_user_id: number | null;
  is_system_default: number;
  smtpHost: string;
  smtpPort: number;
  smtp_secure: number;
  smtpUser: string;
  imap_secure: number;
  imapHost: string;
  imapPort: number;
  imapUser: string;
  smtp_password: string;
  imap_password: string;
  created_by: number;
  created_at: string;
  updated_at: string;
};

const router = Router();
router.use(auth);

function rejectSimulationConnection(res: any, protocol: "SMTP" | "IMAP"): boolean {
  if (config.APP_MODE !== "simulation") return false;
  res.set("Cache-Control", "no-store");
  res.status(503).json({
    success: false,
    code: "EXTERNAL_MAIL_DISABLED_IN_SIMULATION",
    error: `Kết nối ${protocol} bị vô hiệu hóa trong chế độ Simulation.`,
  });
  return true;
}

function mapMailAccountRow(row: Record<string, unknown>): MailAccountRow {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    mailboxType: row.mailbox_type as MailAccountInput["mailboxType"],
    owner_user_id: row.owner_user_id === null ? null : Number(row.owner_user_id),
    is_system_default: Number(row.is_system_default),
    smtpHost: String(row.smtp_host),
    smtpPort: Number(row.smtp_port),
    smtp_secure: Number(row.smtp_secure),
    smtpUser: String(row.smtp_user),
    smtp_password: String(row.smtp_password),
    imapHost: String(row.imap_host),
    imapPort: Number(row.imap_port),
    imap_secure: Number(row.imap_secure),
    imapUser: String(row.imap_user),
    imap_password: String(row.imap_password),
    created_by: Number(row.created_by),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function currentUser(req: any): { id: number; role: string; account_type?: string } | null {
  const user = req.user || req.session?.user;
  const id = Number(user?.id);
  if (!Number.isSafeInteger(id) || id <= 0 || getAccountType(user) !== "INTERNAL") return null;
  return { id, role: String(user?.role || ""), account_type: user?.account_type };
}

function canManageMail(user: { role: string }): boolean {
  const role = mapRoleToDb(user.role);
  if (role === "admin") return true;
  const permission = db.prepare("SELECT manageUsers FROM role_permissions WHERE role = ?").get(role) as
    { manageUsers?: number } | undefined;
  return Boolean(permission?.manageUsers);
}

function getAccount(accountId: string): MailAccountRow | undefined {
  const row = db.prepare("SELECT * FROM mail_accounts WHERE id = ?").get(accountId) as Record<string, unknown> | undefined;
  return row ? mapMailAccountRow(row) : undefined;
}

function getAccountAccess(
  account: MailAccountRow,
  user: { id: number; role: string },
  action: "read" | "send" | "manage",
): boolean {
  if (account.mailboxType === "individual") {
    return account.owner_user_id === user.id;
  }
  if (canManageMail(user)) return true;
  if (action === "manage") return false;
  const member = db.prepare(
    "SELECT can_read, can_send FROM mail_account_members WHERE account_id = ? AND user_id = ?",
  ).get(account.id, user.id) as { can_read?: number; can_send?: number } | undefined;
  if (!member) return false;
  return action === "read" ? Boolean(member.can_read) : Boolean(member.can_send);
}

function safeAccount(account: MailAccountRow, user: { id: number; role: string }) {
  const canManage = account.mailboxType === "shared"
    ? canManageMail(user)
    : account.owner_user_id === user.id;
  const memberIds = canManage
    ? (db.prepare("SELECT user_id FROM mail_account_members WHERE account_id = ? ORDER BY user_id")
      .all(account.id) as Array<{ user_id: number }>).map((member) => member.user_id)
    : [];
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    mailboxType: account.mailboxType,
    ownerUserId: account.owner_user_id,
    isSystemDefault: Boolean(account.is_system_default),
    smtpHost: account.smtpHost,
    smtpPort: account.smtpPort,
    smtpSecure: Boolean(account.smtp_secure),
    smtpUser: account.smtpUser,
    hasSmtpPassword: Boolean(account.smtp_password),
    imapHost: account.imapHost,
    imapPort: account.imapPort,
    imapSecure: Boolean(account.imap_secure),
    imapUser: account.imapUser,
    hasImapPassword: Boolean(account.imap_password),
    memberIds,
    canManage,
    canSend: getAccountAccess(account, user, "send"),
    createdAt: account.created_at,
    updatedAt: account.updated_at,
  };
}

function getImapClient(account: MailAccountRow): ImapFlow {
  if (config.APP_MODE === "simulation") {
    throw new Error("External IMAP connections are disabled in simulation mode.");
  }
  return new ImapFlow({
    host: account.imapHost,
    port: account.imapPort,
    secure: Boolean(account.imap_secure),
    doSTARTTLS: !account.imap_secure,
    auth: {
      user: account.imapUser,
      pass: decryptSecret(account.imap_password),
    },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

function getSmtpTransport(account: MailAccountRow) {
  if (config.APP_MODE === "simulation") {
    throw new Error("External SMTP connections are disabled in simulation mode.");
  }
  return nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: Boolean(account.smtp_secure),
    requireTLS: !account.smtp_secure,
    auth: {
      user: account.smtpUser,
      pass: decryptSecret(account.smtp_password),
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

function parseAccountInput(body: unknown, current?: MailAccountRow): MailAccountInput | null {
  if (!current) return validateMailAccountInput(body);
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const submitted = body as Record<string, unknown>;
  const merged: Record<string, unknown> = {
    name: current.name,
    email: current.email,
    mailboxType: current.mailboxType,
    smtpHost: current.smtpHost,
    smtpPort: current.smtpPort,
    smtpSecure: Boolean(current.smtp_secure),
    smtpUser: current.smtpUser,
    smtpPassword: current.smtp_password,
    imapHost: current.imapHost,
    imapPort: current.imapPort,
    imapSecure: Boolean(current.imap_secure),
    imapUser: current.imapUser,
    imapPassword: current.imap_password,
    ...submitted,
  };
  merged.mailboxType = current.mailboxType;
  merged.smtpPassword = typeof submitted.smtpPassword === "string" && submitted.smtpPassword
    ? submitted.smtpPassword : current.smtp_password;
  merged.imapPassword = typeof submitted.imapPassword === "string" && submitted.imapPassword
    ? submitted.imapPassword : current.imap_password;
  return validateMailAccountInput(merged);
}

function normalizeMemberIds(value: unknown): number[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 200) return null;
  const ids = value.map(Number);
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return null;
  return [...new Set(ids)];
}

router.get("/accounts", (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(403).json({ success: false, error: "Mail Center chỉ dành cho tài khoản nội bộ." });
  const rows = db.prepare(`
    SELECT DISTINCT account.*
    FROM mail_accounts account
    LEFT JOIN mail_account_members member
      ON member.account_id = account.id AND member.user_id = ?
    WHERE (account.mailbox_type = 'individual' AND account.owner_user_id = ?)
       OR (account.mailbox_type = 'shared' AND (? = 1 OR member.can_read = 1))
    ORDER BY account.mailbox_type, account.name
  `).all(user.id, user.id, canManageMail(user) ? 1 : 0) as Array<Record<string, unknown>>;
  return res.json({ success: true, data: rows.map((row) => safeAccount(mapMailAccountRow(row), user)) });
});

router.get("/users", requirePermission("manageUsers"), (_req, res) => {
  const users = db.prepare(`
    SELECT id, name, username, email, role
    FROM users
    WHERE COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
    ORDER BY name, username
  `).all();
  return res.json({ success: true, data: users });
});

router.post("/accounts", (req, res, next) => {
  const input = validateMailAccountInput(req.body);
  if (!input) return res.status(400).json({ success: false, error: "Thông tin SMTP/IMAP hoặc email không hợp lệ." });
  if (input.mailboxType === "shared") {
    return requirePermission("manageUsers")(req, res, next);
  }
  return next();
}, (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(403).json({ success: false, error: "Mail Center chỉ dành cho tài khoản nội bộ." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa cấu hình khóa mã hóa AI_SECRETS_ENCRYPTION_KEY." });
  }
  const input = validateMailAccountInput(req.body);
  if (!input) return res.status(400).json({ success: false, error: "Thông tin SMTP/IMAP hoặc email không hợp lệ." });
  const memberIds = input.mailboxType === "shared" ? normalizeMemberIds(req.body.memberIds) : [];
  if (!memberIds) return res.status(400).json({ success: false, error: "Danh sách người được cấp quyền không hợp lệ." });
  const isSystemDefault = req.body.isSystemDefault === true;
  if (isSystemDefault && input.mailboxType !== "shared") {
    return res.status(400).json({ success: false, error: "Chỉ hộp thư chung mới có thể dùng để gửi email hệ thống." });
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  const create = db.transaction(() => {
    if (isSystemDefault) db.prepare("UPDATE mail_accounts SET is_system_default = 0 WHERE is_system_default = 1").run();
    db.prepare(`
      INSERT INTO mail_accounts (
        id, name, email, mailbox_type, owner_user_id, is_system_default,
        smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password,
        imap_host, imap_port, imap_secure, imap_user, imap_password,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, input.name, input.email, input.mailboxType,
      input.mailboxType === "individual" ? user.id : null,
      Number(isSystemDefault),
      input.smtpHost, input.smtpPort, Number(input.smtpSecure), input.smtpUser, encryptSecret(input.smtpPassword),
      input.imapHost, input.imapPort, Number(input.imapSecure), input.imapUser, encryptSecret(input.imapPassword),
      user.id, now, now,
    );
    if (input.mailboxType === "shared") {
      const addMember = db.prepare("INSERT INTO mail_account_members (account_id, user_id) VALUES (?, ?)");
      for (const memberId of memberIds) addMember.run(id, memberId);
    }
  });
  create();
  const account = getAccount(id);
  if (!account) throw new Error("Mail account was saved but could not be reloaded.");
  return res.status(201).json({ success: true, data: safeAccount(account, user) });
});

router.put("/accounts/:accountId", (req, res, next) => {
  const account = getAccount(req.params.accountId);
  if (!account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (account.mailboxType === "shared") return requirePermission("manageUsers")(req, res, next);
  return next();
}, (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (account.mailboxType === "individual" && account.owner_user_id !== user.id) {
    return res.status(403).json({ success: false, error: "Bạn không có quyền sửa hộp thư này." });
  }
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa cấu hình khóa mã hóa AI_SECRETS_ENCRYPTION_KEY." });
  }
  const input = parseAccountInput(req.body, account);
  if (!input) return res.status(400).json({ success: false, error: "Thông tin SMTP/IMAP hoặc email không hợp lệ." });
  const submitted = req.body as Record<string, unknown>;
  const isSystemDefault = typeof submitted.isSystemDefault === "boolean"
    ? submitted.isSystemDefault
    : Boolean(account.is_system_default);
  if (isSystemDefault && account.mailboxType !== "shared") {
    return res.status(400).json({ success: false, error: "Chỉ hộp thư chung mới có thể dùng để gửi email hệ thống." });
  }
  const now = new Date().toISOString();
  const updateAccount = db.transaction(() => {
    if (isSystemDefault) db.prepare("UPDATE mail_accounts SET is_system_default = 0 WHERE is_system_default = 1").run();
    db.prepare(`
      UPDATE mail_accounts
      SET name = ?, email = ?, is_system_default = ?, smtp_host = ?, smtp_port = ?, smtp_secure = ?, smtp_user = ?,
          smtp_password = ?, imap_host = ?, imap_port = ?, imap_secure = ?, imap_user = ?,
          imap_password = ?, updated_at = ?
      WHERE id = ?
    `).run(
      input.name, input.email, Number(isSystemDefault), input.smtpHost, input.smtpPort, Number(input.smtpSecure), input.smtpUser,
      typeof submitted.smtpPassword === "string" && submitted.smtpPassword
        ? encryptSecret(input.smtpPassword)
        : account.smtp_password,
      input.imapHost, input.imapPort, Number(input.imapSecure), input.imapUser,
      typeof submitted.imapPassword === "string" && submitted.imapPassword
        ? encryptSecret(input.imapPassword)
        : account.imap_password,
      now, account.id,
    );
  });
  updateAccount();
  const updated = getAccount(account.id);
  if (!updated) throw new Error("Mail account was updated but could not be reloaded.");
  return res.json({ success: true, data: safeAccount(updated, user) });
});

router.put("/accounts/:accountId/members", requirePermission("manageUsers"), (req, res) => {
  const account = getAccount(req.params.accountId);
  if (!account || account.mailboxType !== "shared") {
    return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư chung." });
  }
  const memberIds = normalizeMemberIds(req.body?.memberIds);
  if (!memberIds) return res.status(400).json({ success: false, error: "Danh sách người được cấp quyền không hợp lệ." });
  const existingUsers = new Set((db.prepare(`
    SELECT id FROM users
    WHERE COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
  `).all() as Array<{ id: number }>).map((row) => row.id));
  if (memberIds.some((id) => !existingUsers.has(id))) {
    return res.status(400).json({ success: false, error: "Chỉ có thể cấp quyền cho người dùng nội bộ đang tồn tại." });
  }
  const updateMembers = db.transaction(() => {
    db.prepare("DELETE FROM mail_account_members WHERE account_id = ?").run(account.id);
    const addMember = db.prepare("INSERT INTO mail_account_members (account_id, user_id) VALUES (?, ?)");
    for (const memberId of memberIds) addMember.run(account.id, memberId);
  });
  updateMembers();
  return res.json({ success: true, memberIds });
});

router.delete("/accounts/:accountId", (req, res, next) => {
  const account = getAccount(req.params.accountId);
  if (!account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (account.mailboxType === "shared") return requirePermission("manageUsers")(req, res, next);
  return next();
}, (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (account.mailboxType === "individual" && account.owner_user_id !== user.id) {
    return res.status(403).json({ success: false, error: "Bạn không có quyền xóa hộp thư này." });
  }
  db.prepare("DELETE FROM mail_accounts WHERE id = ?").run(account.id);
  return res.json({ success: true });
});

router.post("/accounts/:accountId/test", async (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa có khóa mã hóa để mở thông tin kết nối hộp thư." });
  }
  if (!getAccountAccess(account, user, "manage")) {
    return res.status(403).json({ success: false, error: "Chỉ chủ hộp thư cá nhân hoặc người quản lý được kiểm tra kết nối." });
  }
  const protocol = req.body?.protocol;
  if (protocol !== "smtp" && protocol !== "imap") {
    return res.status(400).json({ success: false, error: "Chọn kết nối SMTP hoặc IMAP cần kiểm tra." });
  }
  if (rejectSimulationConnection(res, protocol.toUpperCase() as "SMTP" | "IMAP")) return;
  try {
    if (protocol === "smtp") {
      const transport = getSmtpTransport(account);
      try {
        await transport.verify();
      } finally {
        transport.close();
      }
    } else {
      const client = getImapClient(account);
      try {
        await client.connect();
        await client.logout();
      } catch (error) {
        client.close();
        throw error;
      }
    }
    return res.json({ success: true, message: `Kết nối ${protocol.toUpperCase()} thành công.` });
  } catch (error) {
    console.error(`[Mail Center] ${protocol.toUpperCase()} connection test failed for ${account.email}:`, error);
    return res.status(502).json({ success: false, error: `Không thể kết nối ${protocol.toUpperCase()}. Hãy kiểm tra máy chủ, cổng, TLS và thông tin đăng nhập.` });
  }
});

router.get("/accounts/:accountId/folders", async (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa có khóa mã hóa để mở thông tin kết nối hộp thư." });
  }
  if (!getAccountAccess(account, user, "read")) {
    return res.status(403).json({ success: false, error: "Bạn không được cấp quyền xem hộp thư này." });
  }
  if (rejectSimulationConnection(res, "IMAP")) return;
  let client: ReturnType<typeof getImapClient> | undefined;
  try {
    client = getImapClient(account);
    await client.connect();
    const folders = await client.list();
    await client.logout();
    return res.json({
      success: true,
      data: folders.map((folder) => ({ path: folder.path, name: folder.name, specialUse: folder.specialUse || null })),
    });
  } catch (error) {
    client?.close();
    console.error(`[Mail Center] IMAP folder listing failed for ${account.email}:`, error);
    return res.status(502).json({ success: false, error: "Không thể đọc thư mục IMAP. Hãy kiểm tra lại cấu hình hộp thư." });
  }
});

router.get("/accounts/:accountId/messages", async (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa có khóa mã hóa để mở thông tin kết nối hộp thư." });
  }
  if (!getAccountAccess(account, user, "read")) {
    return res.status(403).json({ success: false, error: "Bạn không được cấp quyền xem hộp thư này." });
  }
  const folder = typeof req.query.folder === "string" ? req.query.folder : "INBOX";
  if (!folder || folder.length > 200 || /[\r\n]/.test(folder)) {
    return res.status(400).json({ success: false, error: "Tên thư mục không hợp lệ." });
  }
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : 30;
  if (rejectSimulationConnection(res, "IMAP")) return;
  let client: ReturnType<typeof getImapClient> | undefined;
  try {
    client = getImapClient(account);
    await client.connect();
    const mailbox = await client.mailboxOpen(folder, { readOnly: true });
    const exists = typeof mailbox === "object" ? mailbox.exists : 0;
    if (!exists) {
      await client.logout();
      return res.json({ success: true, data: [], total: 0 });
    }
    const start = Math.max(1, exists - limit + 1);
    const messages = [];
    for await (const message of client.fetch(`${start}:${exists}`, {
      uid: true,
      envelope: true,
      flags: true,
      size: true,
    })) {
      messages.push({
        uid: message.uid,
        subject: message.envelope?.subject || "(Không có tiêu đề)",
        from: message.envelope?.from?.map((address) => ({
          name: address.name || "",
          address: address.address || "",
        })) || [],
        to: message.envelope?.to?.map((address) => address.address || "").filter(Boolean) || [],
        date: message.envelope?.date ? new Date(message.envelope.date).toISOString() : null,
        flags: [...(message.flags || [])],
        size: message.size || 0,
      });
    }
    await client.logout();
    return res.json({ success: true, data: messages.reverse(), total: exists, folder });
  } catch (error) {
    client?.close();
    console.error(`[Mail Center] IMAP message listing failed for ${account.email}:`, error);
    return res.status(502).json({ success: false, error: "Không thể tải thư đến. Hãy kiểm tra kết nối IMAP." });
  }
});

router.get("/accounts/:accountId/messages/:uid", async (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  const uid = Number(req.params.uid);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa có khóa mã hóa để mở thông tin kết nối hộp thư." });
  }
  if (!Number.isSafeInteger(uid) || uid < 1) return res.status(400).json({ success: false, error: "Mã thư không hợp lệ." });
  if (!getAccountAccess(account, user, "read")) {
    return res.status(403).json({ success: false, error: "Bạn không được cấp quyền xem hộp thư này." });
  }
  const folder = typeof req.query.folder === "string" ? req.query.folder : "INBOX";
  if (!folder || folder.length > 200 || /[\r\n]/.test(folder)) {
    return res.status(400).json({ success: false, error: "Tên thư mục không hợp lệ." });
  }
  if (rejectSimulationConnection(res, "IMAP")) return;
  let client: ReturnType<typeof getImapClient> | undefined;
  try {
    client = getImapClient(account);
    await client.connect();
    await client.mailboxOpen(folder, { readOnly: true });
    const metadata = await client.fetchOne(uid, { uid: true, envelope: true, size: true }, { uid: true });
    if (!metadata) {
      await client.logout();
      return res.status(404).json({ success: false, error: "Không tìm thấy thư." });
    }
    if (!Number.isSafeInteger(metadata.size) || (metadata.size || 0) > 2 * 1024 * 1024) {
      await client.logout();
      return res.status(413).json({ success: false, error: "Thư vượt quá giới hạn xem trước 2 MB." });
    }
    const message = await client.fetchOne(uid, { source: true }, { uid: true });
    if (!message || !message.source) {
      await client.logout();
      return res.status(404).json({ success: false, error: "Không thể tải nội dung thư." });
    }
    const parsed = await simpleParser(message.source);
    await client.logout();
    return res.json({
      success: true,
      data: {
        uid,
        subject: parsed.subject || metadata.envelope?.subject || "(Không có tiêu đề)",
        from: parsed.from?.text || "",
        to: parsed.to ? (Array.isArray(parsed.to) ? parsed.to.map((item) => item.text).join(", ") : parsed.to.text) : "",
        date: parsed.date?.toISOString() || null,
        text: (parsed.text || "").slice(0, 100_000),
        attachments: parsed.attachments.map(({ filename, contentType, size }) => ({ filename, contentType, size })),
      },
    });
  } catch (error) {
    client?.close();
    console.error(`[Mail Center] IMAP message retrieval failed for ${account.email}:`, error);
    return res.status(502).json({ success: false, error: "Không thể mở thư. Hãy kiểm tra kết nối IMAP." });
  }
});

router.post("/accounts/:accountId/send", async (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({ success: false, error: "Máy chủ chưa có khóa mã hóa để mở thông tin kết nối hộp thư." });
  }
  if (!getAccountAccess(account, user, "send")) {
    return res.status(403).json({ success: false, error: "Bạn không được cấp quyền gửi thư từ hộp thư này." });
  }
  const recipients = validateMailRecipients(req.body?.to);
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
  const text = typeof req.body?.text === "string" ? req.body.text : "";
  if (!recipients || !subject || subject.length > 500 || !text.trim() || text.length > 100_000) {
    return res.status(400).json({ success: false, error: "Người nhận, tiêu đề hoặc nội dung thư không hợp lệ." });
  }
  if (rejectSimulationConnection(res, "SMTP")) return;

  const logId = randomUUID();
  const createdAt = new Date().toISOString();
  let transport: ReturnType<typeof nodemailer.createTransport> | undefined;
  let messageId = "";

  try {
    transport = getSmtpTransport(account);
    const result = await transport.sendMail({
      from: `${account.name} <${account.email}>`,
      to: recipients,
      subject,
      text,
    });
    messageId = result.messageId || "";
  } catch (error) {
    console.error(`[Mail Center] SMTP send failed for ${account.email}:`, error);
    try {
      db.prepare(`
        INSERT INTO mail_logs (id, account_id, actor_user_id, direction, recipients, subject, status, error, created_at)
        VALUES (?, ?, ?, 'outbound', ?, ?, 'failed', 'SMTP send failed', ?)
      `).run(logId, account.id, user.id, recipients.join(", "), subject, createdAt);
    } catch (logError) {
      console.error("[Mail Center] Could not persist SMTP failure log:", logError);
    }
    return res.status(502).json({
      success: false,
      error: "Không gửi được thư qua SMTP. Hãy kiểm tra kết nối và nhật ký gửi.",
    });
  } finally {
    transport?.close();
  }

  // Email đã được SMTP chấp nhận: lỗi ghi nhật ký không được biến thành lỗi gửi thư.
  try {
    db.prepare(`
      INSERT INTO mail_logs (id, account_id, actor_user_id, direction, recipients, subject, status, message_id, created_at)
      VALUES (?, ?, ?, 'outbound', ?, ?, 'sent', ?, ?)
    `).run(logId, account.id, user.id, recipients.join(", "), subject, messageId, createdAt);
  } catch (logError) {
    console.error(`[Mail Center] Email accepted by SMTP but sent-log persistence failed for ${account.email}:`, logError);
    return res.status(500).json({
      success: false,
      code: "MAIL_SENT_LOG_FAILED",
      messageAccepted: true,
      logId,
      error: "Máy chủ email đã chấp nhận thư nhưng hệ thống không lưu được nhật ký. Vui lòng kiểm tra nhật ký trước khi gửi lại để tránh gửi trùng.",
    });
  }

  return res.json({ success: true, messageId, logId });
});

router.get("/accounts/:accountId/logs", (req, res) => {
  const user = currentUser(req);
  const account = getAccount(req.params.accountId);
  if (!user || !account) return res.status(404).json({ success: false, error: "Không tìm thấy hộp thư." });
  if (!getAccountAccess(account, user, "read")) {
    return res.status(403).json({ success: false, error: "Bạn không được cấp quyền xem nhật ký hộp thư này." });
  }
  const logs = db.prepare(`
    SELECT id, actor_user_id AS actorUserId, direction, recipients, subject, status, message_id AS messageId, error, created_at AS createdAt
    FROM mail_logs
    WHERE account_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `).all(account.id);
  return res.json({ success: true, data: logs });
});

export default router;
