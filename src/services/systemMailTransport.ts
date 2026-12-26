import nodemailer, { type Transporter } from "nodemailer";
import db from "../db/database";
import { config } from "../config/env";
import { decryptSecret, isSecretEncryptionReady } from "./secretEncryption";

interface SystemMailSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
}

interface SystemMailer {
  mailer: Transporter;
  from: string;
}

export function getSystemMailSettings(): SystemMailSettings | null {
  if (config.APP_MODE === "simulation") return null;

  const account = db.prepare(`
    SELECT email, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password
    FROM mail_accounts
    WHERE mailbox_type = 'shared' AND is_system_default = 1
    LIMIT 1
  `).get() as {
    email: string;
    smtp_host: string;
    smtp_port: number;
    smtp_secure: number;
    smtp_user: string;
    smtp_password: string;
  } | undefined;

  if (account) {
    if (!isSecretEncryptionReady()) {
      throw new Error("AI_SECRETS_ENCRYPTION_KEY is required to use the configured system mail account.");
    }
    return {
      host: account.smtp_host,
      port: account.smtp_port,
      secure: Boolean(account.smtp_secure),
      user: account.smtp_user,
      password: decryptSecret(account.smtp_password),
      from: account.email,
    };
  }

  const host = config.SMTP_HOST.trim();
  const user = config.SMTP_USER.trim();
  const password = config.SMTP_PASSWORD;
  const from = config.SMTP_FROM.trim() || user;
  if (!host || !user || !password || !from) return null;
  return { host, port: config.SMTP_PORT, secure: config.SMTP_SECURE, user, password, from };
}

export function createSystemMailer(): SystemMailer | null {
  const settings = getSystemMailSettings();
  if (!settings) return null;
  return {
    mailer: nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      requireTLS: !settings.secure,
      auth: { user: settings.user, pass: settings.password },
      tls: { minVersion: "TLSv1.2" },
    }),
    from: settings.from,
  };
}
