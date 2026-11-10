import db from "../../db/database";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { config } from "../../config/env";
import { validatePassword } from "../../utils/password";
import { enrichUsersWithStaffCode } from "../../utils/staffCode";
import { mapRoleToDb } from "../../utils/role";
import { randomUUID } from "node:crypto";

export interface AuthenticatedUser {
  id: number;
  username: string;
  name: string;
  role: string;
  title?: string;
  staff_code?: string;
  branch?: string;
  phone?: string;
  email?: string;
  avatar?: string;
  practice_areas?: string;
  account_type?: string;
  password_reset_required?: number;
}

export class AuthService {
  public static claimLoginSession(
    userId: number,
    sessionId: string,
    expiresAt: number,
    previousSessionId?: string
  ): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !sessionId || !Number.isFinite(expiresAt)) {
      throw new TypeError("A valid user, session, and expiration are required.");
    }

    return db.transaction(() => {
      const now = Date.now();
      db.prepare("DELETE FROM account_login_sessions WHERE expires_at <= ?").run(now);
      const active = db.prepare("SELECT session_id FROM account_login_sessions WHERE user_id = ?")
        .get(userId) as { session_id: string } | undefined;

      if (active && active.session_id !== previousSessionId) return false;

      if (active) {
        db.prepare(`
          UPDATE account_login_sessions
          SET session_id = ?, expires_at = ?, created_at = CURRENT_TIMESTAMP
          WHERE user_id = ? AND session_id = ?
        `).run(sessionId, expiresAt, userId, active.session_id);
      } else {
        db.prepare(`
          INSERT INTO account_login_sessions (user_id, session_id, expires_at)
          VALUES (?, ?, ?)
        `).run(userId, sessionId, expiresAt);
      }
      return true;
    }).immediate();
  }

  public static isLoginSessionActive(userId: number, sessionId: string): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !sessionId) return false;
    const active = db.prepare(`
      SELECT 1 FROM account_login_sessions
      WHERE user_id = ? AND session_id = ? AND expires_at > ?
    `).get(userId, sessionId, Date.now());
    return Boolean(active);
  }

  public static hasOtherActiveLoginSession(userId: number, currentSessionId?: string): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0) return false;
    const active = db.prepare(`
      SELECT 1 FROM account_login_sessions
      WHERE user_id = ? AND expires_at > ?
        AND (? IS NULL OR session_id <> ?)
      LIMIT 1
    `).get(userId, Date.now(), currentSessionId || null, currentSessionId || null);
    return Boolean(active);
  }

  public static releaseLoginSession(userId: number, sessionId: string): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !sessionId) return false;
    const result = db.prepare("DELETE FROM account_login_sessions WHERE user_id = ? AND session_id = ?")
      .run(userId, sessionId);
    return result.changes > 0;
  }

  public static revokeLoginSession(userId: number): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0) return false;
    const result = db.prepare("DELETE FROM account_login_sessions WHERE user_id = ?").run(userId);
    return result.changes > 0;
  }

  public static revokeAllLoginSessions(userId: number, performedBy: string): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !performedBy.trim()) {
      throw new TypeError("A valid user and audit identity are required.");
    }

    const performedAt = new Date().toISOString();
    return db.transaction(() => {
      const result = db.prepare("DELETE FROM account_login_sessions WHERE user_id = ?").run(userId);
      db.prepare(`
        INSERT INTO audit_logs (
          id, user, action, entityType, entityId, performedBy, performedAt,
          reason, result, time, details
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        performedBy,
        "LOGOUT_ALL_LOGIN_SESSIONS",
        "account_login_sessions",
        String(userId),
        performedBy,
        performedAt,
        "Account owner revoked all login sessions after password verification.",
        "SUCCESS",
        performedAt,
        "Self-service session recovery"
      );
      return result.changes > 0;
    }).immediate();
  }

  private static isProtectedAdmin(user: any): boolean {
    return String(user?.username || '').toLowerCase() === 'admin' || mapRoleToDb(user?.role) === 'admin';
  }

  public static getLoginLock(dbUser: any): { locked: boolean; retryAfterSeconds: number } {
    const lockedUntil = dbUser?.locked_until ? new Date(dbUser.locked_until).getTime() : 0;
    if (!lockedUntil || lockedUntil <= Date.now()) {
      return { locked: false, retryAfterSeconds: 0 };
    }
    return { locked: true, retryAfterSeconds: Math.ceil((lockedUntil - Date.now()) / 1000) };
  }

  public static recordFailedLogin(dbUser: any): void {
    const userId = Number(dbUser?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new TypeError("A valid user is required to record a failed login.");
    }

    db.transaction(() => {
      const currentUser = db.prepare(`
        SELECT id, username, role, login_failures, locked_until
        FROM users
        WHERE id = ?
      `).get(userId) as {
        id: number;
        username?: string;
        role?: string;
        login_failures?: number;
        locked_until?: string | null;
      } | undefined;
      if (!currentUser) return;

      const now = Date.now();
      const lockedUntilMs = currentUser.locked_until ? Date.parse(currentUser.locked_until) : 0;
      if (Number.isFinite(lockedUntilMs) && lockedUntilMs > now) return;

      const isProtectedAdmin = AuthService.isProtectedAdmin(currentUser);
      const failures = Math.max(0, Number(currentUser.login_failures) || 0) + 1;
      const maxFailures = isProtectedAdmin ? 5 : 10;
      const lockMinutes = isProtectedAdmin ? 30 : 10;
      const lockedUntil = failures >= maxFailures
        ? new Date(now + lockMinutes * 60 * 1000).toISOString()
        : null;
      db.prepare("UPDATE users SET login_failures = ?, locked_until = ? WHERE id = ?")
        .run(failures >= maxFailures ? 0 : failures, lockedUntil, userId);
    }).immediate();
  }

  public static clearFailedLogins(userId: number): void {
    db.prepare('UPDATE users SET login_failures = 0, locked_until = NULL WHERE id = ?').run(userId);
  }

  /**
   * Finds a user by username, phone number, or email.
   */
  public static findUserByUsernameOrPhone(username: string): any {
    const identifier = String(username || "").trim();
    if (!identifier) return null;
    const normalizedIdentifier = identifier.toLowerCase();
    return db.prepare(`
      SELECT * FROM users
      WHERE LOWER(COALESCE(username, '')) = LOWER(?)
         OR LOWER(COALESCE(phone, '')) = LOWER(?)
         OR LOWER(COALESCE(email, '')) = LOWER(?)
    `).get(normalizedIdentifier, normalizedIdentifier, normalizedIdentifier);
  }

  /**
   * Verifies the provided password against the stored password (supporting bcrypt & plain-text fallback).
   * Automatically migrates plain-text passwords to bcrypt hashes.
   */
  public static verifyAndMigratePassword(password: string, dbUser: any): boolean {
    if (!dbUser || !dbUser.password) {
      return false;
    }

    const storedPassword = String(dbUser.password);

    if (/^\$2[aby]\$\d{2}\$/.test(storedPassword)) {
      if (bcrypt.compareSync(password, storedPassword)) {
        return true;
      }
    }

    if (storedPassword === password) {
      const migratedHash = AuthService.hashPassword(password);
      db.prepare('UPDATE users SET password = ?, password_reset_required = 1, login_failures = 0, locked_until = NULL WHERE id = ?').run(migratedHash, dbUser.id);
      return true;
    }

    return false;
  }

  /**
   * Hashes a plaintext password using bcrypt.
   */
  public static hashPassword(password: string): string {
    return bcrypt.hashSync(password, 12);
  }

  /**
   * Verifies a plaintext password against a bcrypt hash.
   */
  public static verifyPassword(password: string, hash: string): boolean {
    if (!password || !hash) {
      return false;
    }
    return bcrypt.compareSync(password, hash);
  }

  /**
   * Checks whether a device has completed new-device verification before.
   */
  public static isKnownDevice(userId: number, deviceId: string): boolean {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !deviceId.trim()) return false;
    const user = db.prepare("SELECT known_devices FROM users WHERE id = ?")
      .get(userId) as { known_devices: string | null } | undefined;
    if (!user) return false;

    let knownDevices: string[] = [];
    try {
      knownDevices = user.known_devices ? JSON.parse(user.known_devices) : [];
      if (!Array.isArray(knownDevices)) {
        knownDevices = [];
      }
    } catch {
      knownDevices = [];
    }

    const validKnownDevices = Array.from(new Set((knownDevices as string[])
      .map((device) => String(device).trim())
      .filter((device) => device.length > 0)));
    return validKnownDevices.includes(deviceId.trim());
  }

  /**
   * Registers a new device only after the caller has verified its owner.
   */
  public static handleDeviceVerification(
    userId: number,
    deviceId: string | undefined,
    _knownDevicesStr?: string | null,
  ): { isNewDevice: boolean; knownDevices: string[] } {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new TypeError("A valid user is required to register a trusted device.");
    }
    const normalizedDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";
    if (!normalizedDeviceId) {
      const user = db.prepare("SELECT known_devices FROM users WHERE id = ?")
        .get(userId) as { known_devices: string | null } | undefined;
      if (!user) throw new Error("Cannot read trusted devices for a missing user.");
      let knownDevices: unknown = [];
      try {
        knownDevices = user.known_devices ? JSON.parse(user.known_devices) : [];
      } catch {
        knownDevices = [];
      }
      const validKnownDevices = Array.isArray(knownDevices)
        ? Array.from(new Set(knownDevices.map((device) => String(device).trim()).filter(Boolean)))
        : [];
      return { isNewDevice: false, knownDevices: validKnownDevices.slice(0, 20) };
    }

    return db.transaction(() => {
      const user = db.prepare("SELECT known_devices FROM users WHERE id = ?")
        .get(userId) as { known_devices: string | null } | undefined;
      if (!user) throw new Error("Cannot register a device for a missing user.");

      let knownDevices: string[] = [];
      try {
        knownDevices = user.known_devices ? JSON.parse(user.known_devices) : [];
        if (!Array.isArray(knownDevices)) knownDevices = [];
      } catch {
        knownDevices = [];
      }
      const validKnownDevices = Array.from(new Set((knownDevices as string[])
        .map((device) => String(device).trim())
        .filter((device) => device.length > 0)));
      const isNewDevice = !validKnownDevices.includes(normalizedDeviceId);
      const finalKnownDevices = Array.from(new Set(
        isNewDevice ? [...validKnownDevices, normalizedDeviceId] : validKnownDevices,
      )).slice(-20);
      db.prepare('UPDATE users SET known_devices = ? WHERE id = ?').run(JSON.stringify(finalKnownDevices), userId);
      return { isNewDevice, knownDevices: finalKnownDevices };
    }).immediate();
  }

  /**
   * Fetches full user details by ID, enriched with staff code.
   */
  public static getUserDetails(userId: number): AuthenticatedUser | null {
    try {
      const allUsers = db.prepare(`SELECT id, username, name, role, title, staff_code, branch, start_date, contract_type, contract_sign_date, salary, bonus, avatar, phone, email, dob, gender, address, case_id, practice_areas, account_type, password_reset_required FROM users`).all();
      const enriched = enrichUsersWithStaffCode(allUsers);
      const user = enriched.find(u => u.id === userId);
      return user || null;
    } catch (err) {
      console.error("[AuthService] Error fetching user details:", err);
      return null;
    }
  }

  /**
   * Changes a user's password after validating constraints and checking correctness of current password.
   */
  public static changePassword(userId: number, currentPassword: string, newPassword: string, preserveSessionId?: string): { success: boolean; message: string } {
    if (!userId || !currentPassword || !newPassword) {
      return { success: false, message: "Thiếu thông tin mật khẩu" };
    }

    // Validate new password safety
    const passwordValidationError = validatePassword(newPassword);
    if (passwordValidationError) {
      return { success: false, message: passwordValidationError };
    }

    // Fetch user
    const dbUser: any = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    if (!dbUser) {
      return { success: false, message: "Không tìm thấy thông tin tài khoản người dùng" };
    }

    // Verify current password
    let isValid = false;
    if (dbUser.password && (dbUser.password.startsWith('$2b$') || dbUser.password.startsWith('$2a$'))) {
      isValid = bcrypt.compareSync(currentPassword, dbUser.password);
    } else {
      isValid = (dbUser.password === currentPassword);
    }

    if (!isValid) {
      return { success: false, message: "Mật khẩu hiện tại không chính xác" };
    }

    // Update with new hashed password
    const hashedNewPassword = bcrypt.hashSync(newPassword, 12);
    db.transaction(() => {
      db.prepare('UPDATE users SET password = ?, password_reset_required = 0, known_devices = ?, login_failures = 0, locked_until = NULL WHERE id = ?').run(hashedNewPassword, '[]', userId);
      if (preserveSessionId) {
        db.prepare('DELETE FROM account_login_sessions WHERE user_id = ? AND session_id <> ?').run(userId, preserveSessionId);
      } else {
        db.prepare('DELETE FROM account_login_sessions WHERE user_id = ?').run(userId);
      }
    })();
    return { success: true, message: "Đổi mật khẩu thành công" };
  }

  /**
   * Generates a secure JSON Web Token for the user.
   */
  public static generateJwtToken(user: AuthenticatedUser, sessionId: string): string {
    return jwt.sign({ ...user, sid: sessionId }, config.SESSION_SECRET, { expiresIn: '24h' });
  }
}
