import { createHash, randomBytes, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import db from "../../db/database";
import { config } from "../../config/env";
import { verifyDesktopLicense } from "./license-signature";

const TRIAL_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class LicenseError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "LicenseError";
  }
}

export interface LicenseStatus {
  activated: boolean;
  kind?: "trial" | "license";
  startsAt?: string;
  endsAt?: string;
  trialAvailable: boolean;
  trialExpired: boolean;
}

interface ActiveLicenseRow {
  id: string;
  activated_at: string;
  expires_at: string | null;
}

interface TrialRow {
  started_at: string;
  ends_at: string;
}

interface LicenseKeyMigrationRow {
  id: string;
  key_hash: string;
  key_prefix: string;
  label: string;
  status: "active" | "revoked";
  max_activations: number;
  expires_at: string | null;
  created_by: number;
  created_at: string;
  revoked_at: string | null;
}

export function mergeLegacyLicenseState(legacyDatabasePath: string): { keys: number; activations: number; trials: number } {
  const resolvedLegacyPath = path.resolve(legacyDatabasePath);
  if (resolvedLegacyPath === path.resolve(db.name) || !fs.existsSync(resolvedLegacyPath)) {
    return { keys: 0, activations: 0, trials: 0 };
  }

  const legacyDb = new Database(resolvedLegacyPath, { readonly: true, fileMustExist: true });
  try {
    const tableExists = (name: string) => Boolean(legacyDb.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?"
    ).get(name));
    if (!["app_license_keys", "app_license_activations", "app_license_trials"].every(tableExists)) {
      return { keys: 0, activations: 0, trials: 0 };
    }

    const keys = legacyDb.prepare("SELECT * FROM app_license_keys").all() as LicenseKeyMigrationRow[];
    const activations = legacyDb.prepare(
      "SELECT license_id, installation_hash, activated_at FROM app_license_activations"
    ).all() as Array<{ license_id: string; installation_hash: string; activated_at: string }>;
    const trials = legacyDb.prepare(
      "SELECT installation_hash, started_at, ends_at FROM app_license_trials"
    ).all() as Array<{ installation_hash: string; started_at: string; ends_at: string }>;
    const transaction = db.transaction(() => {
      let mergedKeys = 0;
      let mergedActivations = 0;
      let mergedTrials = 0;
      const licenseIds = new Map<string, string>();

      for (const key of keys) {
        let target = db.prepare("SELECT id, key_hash, status, max_activations, expires_at, revoked_at FROM app_license_keys WHERE key_hash = ?")
          .get(key.key_hash) as Pick<LicenseKeyMigrationRow, "id" | "key_hash" | "status" | "max_activations" | "expires_at" | "revoked_at"> | undefined;
        if (!target) {
          const conflictingId = db.prepare("SELECT key_hash FROM app_license_keys WHERE id = ?").get(key.id) as { key_hash: string } | undefined;
          if (conflictingId && conflictingId.key_hash !== key.key_hash) continue;
          db.prepare(`
            INSERT OR IGNORE INTO app_license_keys (
              id, key_hash, key_prefix, label, status, max_activations,
              expires_at, created_by, created_at, revoked_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            key.id, key.key_hash, key.key_prefix, key.label, key.status,
            key.max_activations, key.expires_at, key.created_by, key.created_at, key.revoked_at,
          );
          target = db.prepare("SELECT id, key_hash, status, max_activations, expires_at, revoked_at FROM app_license_keys WHERE key_hash = ?")
            .get(key.key_hash) as typeof target;
          if (target) mergedKeys++;
        } else {
          const expiresAt = [target.expires_at, key.expires_at].filter((value): value is string => Boolean(value)).sort()[0] || null;
          const revoked = target.status === "revoked" || key.status === "revoked";
          db.prepare(`
            UPDATE app_license_keys
            SET status = ?, max_activations = ?, expires_at = ?, revoked_at = ?
            WHERE id = ?
          `).run(
            revoked ? "revoked" : "active",
            Math.min(target.max_activations, key.max_activations),
            expiresAt,
            target.revoked_at || key.revoked_at,
            target.id,
          );
        }
        if (target) licenseIds.set(key.id, target.id);
      }

      const insertActivation = db.prepare(`
        INSERT OR IGNORE INTO app_license_activations (license_id, installation_hash, activated_at)
        VALUES (?, ?, ?)
      `);
      for (const activation of activations) {
        const targetId = licenseIds.get(activation.license_id);
        if (targetId && insertActivation.run(targetId, activation.installation_hash, activation.activated_at).changes) {
          mergedActivations++;
        }
      }

      const findTrial = db.prepare("SELECT started_at, ends_at FROM app_license_trials WHERE installation_hash = ?");
      const insertTrial = db.prepare(`
        INSERT OR IGNORE INTO app_license_trials (installation_hash, started_at, ends_at)
        VALUES (?, ?, ?)
      `);
      const updateTrial = db.prepare(`
        UPDATE app_license_trials SET started_at = ?, ends_at = ? WHERE installation_hash = ?
      `);
      for (const trial of trials) {
        const existing = findTrial.get(trial.installation_hash) as TrialRow | undefined;
        if (!existing) {
          mergedTrials += insertTrial.run(trial.installation_hash, trial.started_at, trial.ends_at).changes;
          continue;
        }
        updateTrial.run(
          existing.started_at < trial.started_at ? existing.started_at : trial.started_at,
          existing.ends_at < trial.ends_at ? existing.ends_at : trial.ends_at,
          trial.installation_hash,
        );
      }

      return { keys: mergedKeys, activations: mergedActivations, trials: mergedTrials };
    });
    return transaction.immediate();
  } finally {
    legacyDb.close();
  }
}

const legacyLicenseDatabasePath = process.env.LEGACY_LICENSE_DB_PATH?.trim();
if (legacyLicenseDatabasePath) {
  const merged = mergeLegacyLicenseState(legacyLicenseDatabasePath);
  if (merged.keys || merged.activations || merged.trials) {
    console.info("Merged existing desktop license state into shared Local data.", merged);
  }
}

function installationHash(installationId: unknown): string {
  if (typeof installationId !== "string" || !UUID_PATTERN.test(installationId)) {
    throw new LicenseError("Mã cài đặt không hợp lệ.", 400, "INVALID_INSTALLATION_ID");
  }
  return createHash("sha256").update(installationId.toLowerCase()).digest("hex");
}

function findActiveLicense(hash: string, now: string): ActiveLicenseRow | undefined {
  return db.prepare(`
    SELECT a.activated_at, k.id, k.expires_at
    FROM app_license_activations a
    JOIN app_license_keys k ON k.id = a.license_id
    WHERE a.installation_hash = ?
      AND k.status = 'active'
      AND (k.expires_at IS NULL OR k.expires_at > ?)
    ORDER BY a.activated_at DESC
    LIMIT 1
  `).get(hash, now) as ActiveLicenseRow | undefined;
}

function findTrial(hash: string): TrialRow | undefined {
  return db.prepare(`
    SELECT started_at, ends_at
    FROM app_license_trials
    WHERE installation_hash = ?
  `).get(hash) as TrialRow | undefined;
}

function hasPriorActivation(hash: string): boolean {
  return Boolean(db.prepare(`
    SELECT 1
    FROM app_license_activations
    WHERE installation_hash = ?
    LIMIT 1
  `).get(hash));
}

export function getLicenseStatus(installationId: unknown, nowMs = Date.now()): LicenseStatus {
  const hash = installationHash(installationId);
  const now = new Date(nowMs).toISOString();
  const activeLicense = findActiveLicense(hash, now);
  const trial = findTrial(hash);
  const trialAvailable = !trial && !hasPriorActivation(hash);
  const activeTrial = Boolean(trial && Date.parse(trial.ends_at) > nowMs);

  if (activeLicense) {
    return {
      activated: true,
      kind: "license",
      startsAt: activeLicense.activated_at,
      endsAt: activeLicense.expires_at || undefined,
      trialAvailable,
      trialExpired: Boolean(trial && !activeTrial),
    };
  }

  if (activeTrial && trial) {
    return {
      activated: true,
      kind: "trial",
      startsAt: trial.started_at,
      endsAt: trial.ends_at,
      trialAvailable: false,
      trialExpired: false,
    };
  }

  return {
    activated: false,
    trialAvailable,
    trialExpired: Boolean(trial),
    ...(trial ? { startsAt: trial.started_at, endsAt: trial.ends_at } : {}),
  };
}

export function startLicenseTrial(installationId: unknown, nowMs = Date.now()): LicenseStatus {
  const hash = installationHash(installationId);
  const transaction = db.transaction(() => {
    const status = getLicenseStatus(installationId, nowMs);
    if (status.activated) return status;
    if (!status.trialAvailable) {
      throw new LicenseError("Thời gian dùng thử trên thiết bị này đã được sử dụng.", 409, "TRIAL_ALREADY_USED");
    }

    const startedAt = new Date(nowMs).toISOString();
    const endsAt = new Date(nowMs + TRIAL_DURATION_MS).toISOString();
    db.prepare(`
      INSERT INTO app_license_trials (installation_hash, started_at, ends_at)
      VALUES (?, ?, ?)
    `).run(hash, startedAt, endsAt);

    return getLicenseStatus(installationId, nowMs);
  });
  return transaction.immediate();
}

function hashLicenseKey(key: string): string {
  return createHash("sha256").update(key.trim().toUpperCase()).digest("hex");
}

export function activateLicenseKey(keyInput: unknown, installationId: unknown, nowMs = Date.now()): LicenseStatus {
  const hash = installationHash(installationId);
  if (typeof keyInput !== "string" || keyInput.trim().length < 12 || keyInput.trim().length > 64) {
    throw new LicenseError("Key bản quyền không hợp lệ.", 400, "INVALID_LICENSE_KEY");
  }

  const normalizedKey = keyInput.trim().toUpperCase();
  const now = new Date(nowMs).toISOString();
  const transaction = db.transaction(() => {
    const license = db.prepare(`
      SELECT id, status, expires_at, max_activations
      FROM app_license_keys
      WHERE key_hash = ?
    `).get(hashLicenseKey(normalizedKey)) as {
      id: string;
      status: "active" | "revoked";
      expires_at: string | null;
      max_activations: number;
    } | undefined;

    if (!license || license.status !== "active") {
      throw new LicenseError("Key không tồn tại hoặc đã bị thu hồi.", 403, "LICENSE_KEY_UNAVAILABLE");
    }
    if (license.expires_at && Date.parse(license.expires_at) <= nowMs) {
      throw new LicenseError("Key bản quyền đã hết hạn.", 410, "LICENSE_KEY_EXPIRED");
    }

    const existing = db.prepare(`
      SELECT 1
      FROM app_license_activations
      WHERE license_id = ? AND installation_hash = ?
    `).get(license.id, hash);
    if (!existing) {
      const count = db.prepare(`
        SELECT COUNT(*) AS count
        FROM app_license_activations
        WHERE license_id = ?
      `).get(license.id) as { count: number };
      if (count.count >= license.max_activations) {
        throw new LicenseError("Key đã đạt giới hạn số thiết bị kích hoạt.", 409, "ACTIVATION_LIMIT_REACHED");
      }
      db.prepare(`
        INSERT INTO app_license_activations (license_id, installation_hash, activated_at)
        VALUES (?, ?, ?)
      `).run(license.id, hash, now);
    }
  });
  transaction.immediate();

  return getLicenseStatus(installationId, nowMs);
}

export function createLicenseKey(
  input: { label?: unknown; maxActivations?: unknown; validDays?: unknown },
  createdBy: number,
  nowMs = Date.now(),
): { id: string; key: string; keyPrefix: string; label: string; maxActivations: number; expiresAt: string | null } {
  const label = typeof input.label === "string" ? input.label.trim() : "";
  const maxActivations = input.maxActivations === undefined ? 5 : Number(input.maxActivations);
  const validDays = input.validDays === undefined || input.validDays === null || input.validDays === ""
    ? null
    : Number(input.validDays);

  if (!Number.isSafeInteger(createdBy) || createdBy <= 0) {
    throw new LicenseError("Không xác định được người tạo key.", 400, "INVALID_CREATOR");
  }
  if (label.length > 120) {
    throw new LicenseError("Tên key không được vượt quá 120 ký tự.", 400, "INVALID_LICENSE_LABEL");
  }
  if (!Number.isInteger(maxActivations) || maxActivations < 1 || maxActivations > 100) {
    throw new LicenseError("Số thiết bị kích hoạt phải từ 1 đến 100.", 400, "INVALID_ACTIVATION_LIMIT");
  }
  if (validDays !== null && (!Number.isInteger(validDays) || validDays < 1 || validDays > 3650)) {
    throw new LicenseError("Thời hạn key phải từ 1 đến 3650 ngày.", 400, "INVALID_LICENSE_DURATION");
  }

  const key = `ADL-${randomBytes(16).toString("hex").toUpperCase().match(/.{1,4}/g)!.join("-")}`;
  const id = randomUUID();
  const keyPrefix = key.slice(0, 8);
  const expiresAt = validDays === null ? null : new Date(nowMs + validDays * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO app_license_keys (
      id, key_hash, key_prefix, label, max_activations, expires_at, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, hashLicenseKey(key), keyPrefix, label, maxActivations, expiresAt, createdBy, new Date(nowMs).toISOString());

  return { id, key, keyPrefix, label, maxActivations, expiresAt };
}

export function listLicenseKeys(nowMs = Date.now()): Array<{
  id: string;
  key_prefix: string;
  label: string;
  status: "active" | "expired" | "revoked";
  max_activations: number;
  activation_count: number;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
}> {
  return db.prepare(`
    SELECT
      k.id,
      k.key_prefix,
      k.label,
      CASE
        WHEN k.status = 'revoked' THEN 'revoked'
        WHEN k.expires_at IS NOT NULL AND k.expires_at <= ? THEN 'expired'
        ELSE 'active'
      END AS status,
      k.max_activations,
      k.expires_at,
      k.created_at,
      k.revoked_at,
      COUNT(a.installation_hash) AS activation_count
    FROM app_license_keys k
    LEFT JOIN app_license_activations a ON a.license_id = k.id
    GROUP BY k.id
    ORDER BY k.created_at DESC
  `).all(new Date(nowMs).toISOString()) as Array<{
    id: string;
    key_prefix: string;
    label: string;
    status: "active" | "expired" | "revoked";
    max_activations: number;
    activation_count: number;
    expires_at: string | null;
    created_at: string;
    revoked_at: string | null;
  }>;
}

export function revokeLicenseKey(id: string, nowMs = Date.now()): boolean {
  const result = db.prepare(`
    UPDATE app_license_keys
    SET status = 'revoked', revoked_at = ?
    WHERE id = ? AND status = 'active'
  `).run(new Date(nowMs).toISOString(), id);
  return result.changes > 0;
}

export function issueLicenseToken(installationId: unknown, nowMs = Date.now()): string {
  const hash = installationHash(installationId);
  if (!getLicenseStatus(installationId, nowMs).activated) {
    throw new LicenseError("Ứng dụng chưa có quyền sử dụng hợp lệ.", 403, "LICENSE_REQUIRED");
  }
  return jwt.sign({ typ: "desktop-license", installationHash: hash }, config.SESSION_SECRET, {
    algorithm: "HS256",
    expiresIn: "365d",
  });
}

export function hasActiveLicenseToken(
  tokenInput: unknown,
  nowMs = Date.now(),
  installationId?: string,
): boolean {
  if (typeof tokenInput !== "string" || !tokenInput) return false;

  // Giấy phép Ed25519: xác minh offline, không phụ thuộc SQLite.
  if (installationId) {
    const signedLicense = verifyDesktopLicense(tokenInput, installationId, nowMs);
    if (signedLicense) return true;
  }

  // JWT HS256: giữ tương thích với cơ chế dùng thử và key cũ.
  try {
    const payload = jwt.verify(tokenInput, config.SESSION_SECRET, { algorithms: ["HS256"] });
    if (!payload || typeof payload === "string" || payload.typ !== "desktop-license") return false;
    const hash = payload.installationHash;
    if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return false;
    if (installationId && hash !== installationHash(installationId)) return false;

    return Boolean(findActiveLicense(hash, new Date(nowMs).toISOString()) || (() => {
      const trial = findTrial(hash);
      return trial && Date.parse(trial.ends_at) > nowMs;
    })());
  } catch {
    return false;
  }
}
export function requireDesktopLicense(req: any, res: any, next: (error?: unknown) => void): void {
  if (req.get("x-app-platform") !== "tauri") {
    next();
    return;
  }

  const path = String(req.path || "").split("?")[0];
  if (["/licensing/status", "/licensing/trial", "/licensing/activate"].includes(path)) {
    next();
    return;
  }

  if (!hasActiveLicenseToken(
    req.get("x-app-license-token"),
    Date.now(),
    req.get("x-app-installation-id"),
  )) {
    res.status(402).json({
      success: false,
      code: "APP_LICENSE_REQUIRED",
      error: "Cần kích hoạt bản quyền hoặc bắt đầu dùng thử để tiếp tục.",
    });
    return;
  }
  next();
}
