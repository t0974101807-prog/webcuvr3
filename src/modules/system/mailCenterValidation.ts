export type MailboxType = "shared" | "individual";

export interface MailAccountInput {
  name: string;
  email: string;
  mailboxType: MailboxType;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassword: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUser: string;
  imapPassword: string;
}

function isValidPort(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 65535;
}

function isValidHost(value: unknown): value is string {
  return typeof value === "string"
    && value.length <= 253
    && value.trim() === value
    && value.length > 0
    && /^[A-Za-z0-9._:-]+$/.test(value);
}

function isValidEmail(value: unknown): value is string {
  return typeof value === "string"
    && value.length <= 254
    && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
}

export function validateMailAccountInput(value: unknown, requirePasswords = true): MailAccountInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const mailboxType = input.mailboxType;
  const smtpHost = input.smtpHost;
  const smtpPort = input.smtpPort;
  const smtpSecure = input.smtpSecure;
  const smtpUser = typeof input.smtpUser === "string" ? input.smtpUser.trim() : "";
  const smtpPassword = typeof input.smtpPassword === "string" ? input.smtpPassword : "";
  const imapHost = input.imapHost;
  const imapPort = input.imapPort;
  const imapSecure = input.imapSecure;
  const imapUser = typeof input.imapUser === "string" ? input.imapUser.trim() : "";
  const imapPassword = typeof input.imapPassword === "string" ? input.imapPassword : "";

  if (
    !name || name.length > 100
    || !isValidEmail(email)
    || (mailboxType !== "shared" && mailboxType !== "individual")
    || !isValidHost(smtpHost) || !isValidPort(smtpPort) || typeof smtpSecure !== "boolean"
    || !smtpUser || smtpUser.length > 254 || (requirePasswords && !smtpPassword) || smtpPassword.length > 4096
    || !isValidHost(imapHost) || !isValidPort(imapPort) || typeof imapSecure !== "boolean"
    || !imapUser || imapUser.length > 254 || (requirePasswords && !imapPassword) || imapPassword.length > 4096
  ) {
    return null;
  }

  return {
    name,
    email,
    mailboxType,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPassword,
    imapHost,
    imapPort,
    imapSecure,
    imapUser,
    imapPassword,
  };
}

export function validateMailRecipients(value: unknown): string[] | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  const recipients = value.split(",").map((address) => address.trim()).filter(Boolean);
  if (!recipients.length || recipients.length > 20 || recipients.some((address) => !isValidEmail(address))) return null;
  return recipients;
}
