import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const originalCwd = process.cwd();
const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-system-mail-simulation-test-"));
process.chdir(isolatedRoot);
Object.assign(process.env, {
  NODE_ENV: "test",
  SQLITE_DATA_DIR: isolatedRoot,
  SQLITE_DB_PATH: path.join(isolatedRoot, "lawfirm.db"),
  ADMIN_INITIAL_PASSWORD: randomBytes(32).toString("hex"),
});

const [{ default: db }, { config }, { createSystemMailer, getSystemMailSettings }] = await Promise.all([
  import("../db/database"),
  import("../config/env"),
  import("./systemMailTransport"),
]);

after(() => {
  db.close();
  process.chdir(originalCwd);
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("simulation mode never creates an outbound mail transport from stored credentials", () => {
  db.prepare(`
    INSERT INTO mail_accounts (
      id, name, email, mailbox_type, is_system_default,
      smtp_host, smtp_port, smtp_user, smtp_password,
      imap_host, imap_port, imap_user, imap_password,
      created_by, created_at, updated_at
    ) VALUES (?, ?, ?, 'shared', 1, ?, 587, ?, ?, ?, 993, ?, ?, 1, ?, ?)
  `).run(
    "simulated-mail-account",
    "Simulated mailbox",
    "mail@example.invalid",
    "smtp.example.invalid",
    "simulated-user",
    "simulated-password",
    "imap.example.invalid",
    "simulated-user",
    "simulated-password",
    new Date().toISOString(),
    new Date().toISOString(),
  );

  const previousMode = config.APP_MODE;
  config.APP_MODE = "simulation";
  try {
    assert.equal(getSystemMailSettings(), null);
    assert.equal(createSystemMailer(), null);
  } finally {
    config.APP_MODE = previousMode;
  }
});