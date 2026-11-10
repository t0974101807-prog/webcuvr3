import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import db from "../../db/database";
import { config } from "../../config/env";

const challengeLifetimeMs = 10 * 60 * 1000;
const maxChallengesPerHour = 5;
const maxVerificationAttempts = 5;

function canUseLocalVerification(): boolean {
  return process.env.NODE_ENV === "development"
    && !config.SMTP_HOST.trim()
    && !config.SMTP_USER.trim()
    && !config.SMTP_PASSWORD
    && !config.SMTP_FROM.trim();
}

export class DeviceLoginVerificationError extends Error {
  constructor(
    public readonly code: "EMAIL_NOT_CONFIGURED" | "EMAIL_DELIVERY_FAILED" | "RATE_LIMITED" | "INVALID_CHALLENGE" | "INVALID_CODE",
    message: string,
  ) {
    super(message);
    this.name = "DeviceLoginVerificationError";
  }
}

interface DeviceChallenge {
  id: string;
  user_id: number;
  device_hash: string;
  code_hash: string;
  expires_at: number;
  attempts: number;
  used_at: number | null;
}

function hash(value: string): string {
  return createHmac("sha256", config.SESSION_SECRET).update(value).digest("hex");
}

function getMailer(): Transporter {
  const host = config.SMTP_HOST.trim();
  const user = config.SMTP_USER.trim();
  const password = config.SMTP_PASSWORD;
  const from = config.SMTP_FROM.trim() || user;
  if (!host || !user || !password || !from) {
    throw new DeviceLoginVerificationError(
      "EMAIL_NOT_CONFIGURED",
      "Chưa cấu hình email bảo mật. Vui lòng liên hệ quản trị viên để hoàn tất cấu hình SMTP.",
    );
  }

  return nodemailer.createTransport({
    host,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    requireTLS: !config.SMTP_SECURE,
    auth: { user, pass: password },
    tls: { minVersion: "TLSv1.2" },
  });
}

function maskEmail(email: string): string {
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return "email đã đăng ký";
  return `${localPart[0]}***@${domain}`;
}

async function sendCode(email: string, code: string): Promise<void> {
  if (canUseLocalVerification()) {
    console.info(`[Auth] Local development device verification code: ${code}`);
    return;
  }

  const mailer = getMailer();
  try {
    await mailer.sendMail({
      from: config.SMTP_FROM.trim() || config.SMTP_USER.trim(),
      to: email,
      subject: "Mã xác minh đăng nhập thiết bị mới",
      text: [
        "Chúng tôi phát hiện yêu cầu đăng nhập Ánh Dương Law Firm từ một thiết bị mới.",
        `Mã xác minh của bạn: ${code}`,
        "Mã có hiệu lực trong 10 phút và chỉ sử dụng được một lần.",
        "Nếu bạn không thực hiện yêu cầu này, hãy đổi mật khẩu và liên hệ quản trị viên.",
      ].join("\n\n"),
    });
  } catch (error) {
    console.error("[Auth] Device verification email delivery failed.", error);
    throw new DeviceLoginVerificationError(
      "EMAIL_DELIVERY_FAILED",
      "Không gửi được mã xác minh. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
    );
  } finally {
    mailer.close();
  }
}

function createChallengeRecord(
  challengeId: string,
  userId: number,
  deviceHash: string,
  codeHash: string,
  now: number,
): void {
  db.transaction(() => {
    db.prepare("DELETE FROM device_login_challenges WHERE created_at <= ?")
      .run(now - 60 * 60 * 1000);
    const recent = db.prepare(`
      SELECT COUNT(*) AS count
      FROM device_login_challenges
      WHERE user_id = ? AND created_at > ?
    `).get(userId, now - 60 * 60 * 1000) as { count: number };
    if (recent.count >= maxChallengesPerHour) {
      throw new DeviceLoginVerificationError(
        "RATE_LIMITED",
        "Đã yêu cầu quá nhiều mã xác minh. Vui lòng thử lại sau một giờ.",
      );
    }

    db.prepare(`
      UPDATE device_login_challenges
      SET used_at = ?
      WHERE user_id = ? AND device_hash = ? AND used_at IS NULL
    `).run(now, userId, deviceHash);
    db.prepare(`
      INSERT INTO device_login_challenges (id, user_id, device_hash, code_hash, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(challengeId, userId, deviceHash, codeHash, now + challengeLifetimeMs, now);
  }).immediate();
}

export type DeviceLoginCodeSender = (email: string, code: string) => Promise<void>;

export async function beginDeviceLoginVerification(
  userId: number,
  email: string,
  deviceId: string,
  send: DeviceLoginCodeSender = sendCode,
): Promise<{ challengeId: string; emailHint: string }> {
  if (!Number.isSafeInteger(userId) || userId <= 0 || !deviceId.trim()) {
    throw new TypeError("A valid user and device are required to verify a new login.");
  }
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const localVerification = canUseLocalVerification();
  if (!isValidEmail && !localVerification) {
    throw new DeviceLoginVerificationError(
      "EMAIL_NOT_CONFIGURED",
      "Tài khoản chưa có email hợp lệ để xác minh thiết bị. Vui lòng liên hệ quản trị viên.",
    );
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const deviceHash = hash(`device:${deviceId.trim()}`);
  const now = Date.now();
  const challengeId = randomUUID();
  createChallengeRecord(challengeId, userId, deviceHash, hash(`${challengeId}:${code}`), now);

  try {
    await send(email, code);
  } catch (error) {
    db.prepare("UPDATE device_login_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL")
      .run(Date.now(), challengeId);
    if (error instanceof DeviceLoginVerificationError) throw error;
    throw error;
  }

  return {
    challengeId,
    emailHint: localVerification ? "terminal chạy ứng dụng local" : maskEmail(email),
  };
}

export async function resendDeviceLoginVerification(
  challengeId: string,
  deviceId: string,
  send: DeviceLoginCodeSender = sendCode,
): Promise<{ challengeId: string; emailHint: string }> {
  const current = db.prepare(`
    SELECT c.user_id, c.device_hash, u.email
    FROM device_login_challenges c
    JOIN users u ON u.id = c.user_id
    WHERE c.id = ? AND c.expires_at > ? AND c.used_at IS NULL AND c.attempts < ?
  `).get(challengeId, Date.now(), maxVerificationAttempts) as {
    user_id: number;
    device_hash: string;
    email: string;
  } | undefined;
  if (!current || current.device_hash !== hash(`device:${deviceId.trim()}`)) {
    throw new DeviceLoginVerificationError("INVALID_CHALLENGE", "Yêu cầu xác minh không hợp lệ hoặc đã hết hạn.");
  }
  return beginDeviceLoginVerification(current.user_id, current.email, deviceId, send);
}

export function verifyDeviceLoginCode(challengeId: string, deviceId: string, code: string): number {
  const now = Date.now();
  const deviceHash = hash(`device:${deviceId.trim()}`);
  const result = db.transaction(() => {
    const challenge = db.prepare("SELECT * FROM device_login_challenges WHERE id = ?")
      .get(challengeId) as DeviceChallenge | undefined;
    if (
      !challenge
      || challenge.expires_at <= now
      || challenge.used_at !== null
      || challenge.attempts >= maxVerificationAttempts
      || challenge.device_hash !== deviceHash
    ) {
      return { status: "invalid" as const };
    }

    const expectedHash = hash(`${challengeId}:${code}`);
    const expected = Buffer.from(challenge.code_hash, "hex");
    const actual = Buffer.from(expectedHash, "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      db.prepare("UPDATE device_login_challenges SET attempts = attempts + 1 WHERE id = ?")
        .run(challengeId);
      return { status: "bad-code" as const };
    }

    const result = db.prepare(`
      UPDATE device_login_challenges
      SET used_at = ?
      WHERE id = ? AND used_at IS NULL AND attempts < ? AND expires_at > ?
    `).run(now, challengeId, maxVerificationAttempts, now);
    if (result.changes !== 1) {
      return { status: "invalid" as const };
    }
    return { status: "verified" as const, userId: challenge.user_id };
  }).immediate();
  if (result.status === "bad-code") {
    throw new DeviceLoginVerificationError("INVALID_CODE", "Mã xác minh không đúng hoặc đã hết hạn.");
  }
  if (result.status === "invalid") {
    throw new DeviceLoginVerificationError("INVALID_CHALLENGE", "Yêu cầu xác minh không hợp lệ hoặc đã hết hạn.");
  }
  return result.userId;
}
