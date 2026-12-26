import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import db from "../../db/database";
import {
  activateLicenseKey,
  createLicenseKey,
  getLicenseStatus,
  hasActiveLicenseToken,
  issueLicenseToken,
  LicenseError,
  listLicenseKeys,
  mergeLegacyLicenseState,
  revokeLicenseKey,
  startLicenseTrial,
} from "./licensing.service";

const DAY_MS = 24 * 60 * 60 * 1000;

test("trial is issued once per installation and expires after 30 days", () => {
  const installationId = randomUUID();
  const startedAt = Date.UTC(2026, 0, 1);
  const trial = startLicenseTrial(installationId, startedAt);

  assert.equal(trial.activated, true);
  assert.equal(trial.kind, "trial");
  assert.equal(trial.trialAvailable, false);
  assert.equal(Date.parse(trial.endsAt || "") - startedAt, 30 * DAY_MS);
  assert.equal(hasActiveLicenseToken(issueLicenseToken(installationId, startedAt), startedAt), true);

  assert.throws(
    () => startLicenseTrial(installationId, startedAt + 31 * DAY_MS),
    (error: unknown) => error instanceof LicenseError && error.code === "TRIAL_ALREADY_USED",
  );
  assert.equal(getLicenseStatus(installationId, startedAt + 30 * DAY_MS).activated, false);
});

test("license keys enforce activation limits and revocation immediately removes entitlement", () => {
  const firstInstallation = randomUUID();
  const secondInstallation = randomUUID();
  const now = Date.UTC(2026, 2, 1);
  const created = createLicenseKey({ label: "Test office", maxActivations: 1 }, 1, now);
  const keyHash = db.prepare("SELECT key_hash FROM app_license_keys WHERE id = ?").get(created.id) as { key_hash: string };

  assert.notEqual(keyHash.key_hash, created.key);
  assert.equal(activateLicenseKey(created.key.toLowerCase(), firstInstallation, now).kind, "license");
  assert.throws(
    () => activateLicenseKey(created.key, secondInstallation, now),
    (error: unknown) => error instanceof LicenseError && error.code === "ACTIVATION_LIMIT_REACHED",
  );
  assert.equal(listLicenseKeys().find((license) => license.id === created.id)?.activation_count, 1);

  const token = issueLicenseToken(firstInstallation, now);
  assert.equal(hasActiveLicenseToken(token, now), true);
  assert.equal(revokeLicenseKey(created.id, now + 1), true);
  assert.equal(hasActiveLicenseToken(token, now + 2), false);
  const revokedStatus = getLicenseStatus(firstInstallation, now + 2);
  assert.equal(revokedStatus.activated, false);
  assert.equal(revokedStatus.trialAvailable, false);
});

test("invalid installation ids and license durations are rejected", () => {
  assert.throws(
    () => getLicenseStatus("not-a-uuid"),
    (error: unknown) => error instanceof LicenseError && error.code === "INVALID_INSTALLATION_ID",
  );
  assert.throws(
    () => createLicenseKey({ maxActivations: 0 }, 1),
    (error: unknown) => error instanceof LicenseError && error.code === "INVALID_ACTIVATION_LIMIT",
  );
  assert.throws(
    () => createLicenseKey({ validDays: 3651 }, 1),
    (error: unknown) => error instanceof LicenseError && error.code === "INVALID_LICENSE_DURATION",
  );
});

test("merges legacy desktop license state without extending trials or restoring revoked keys", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "legalos-license-merge-"));
  const legacyPath = path.join(directory, "legacy.db");
  const legacyDb = new Database(legacyPath);
  const licenseId = randomUUID();
  const installationHash = "a".repeat(64);
  legacyDb.exec(`
    CREATE TABLE app_license_keys (
      id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, key_prefix TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, max_activations INTEGER NOT NULL,
      expires_at TEXT, created_by INTEGER NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT
    );
    CREATE TABLE app_license_activations (
      license_id TEXT NOT NULL, installation_hash TEXT NOT NULL, activated_at TEXT NOT NULL,
      PRIMARY KEY (license_id, installation_hash)
    );
    CREATE TABLE app_license_trials (
      installation_hash TEXT PRIMARY KEY, started_at TEXT NOT NULL, ends_at TEXT NOT NULL
    );
  `);
  legacyDb.prepare(`
    INSERT INTO app_license_keys (
      id, key_hash, key_prefix, label, status, max_activations, created_by, created_at
    ) VALUES (?, ?, ?, ?, 'revoked', 5, 1, '2026-01-01T00:00:00.000Z')
  `).run(licenseId, randomUUID(), "ADL-TEST", "Legacy revoked key");
  legacyDb.prepare(`
    INSERT INTO app_license_activations (license_id, installation_hash, activated_at)
    VALUES (?, ?, '2026-01-02T00:00:00.000Z')
  `).run(licenseId, installationHash);
  legacyDb.prepare(`
    INSERT INTO app_license_trials (installation_hash, started_at, ends_at)
    VALUES (?, '2026-01-01T00:00:00.000Z', '2026-01-31T00:00:00.000Z')
  `).run(installationHash);
  legacyDb.close();

  try {
    assert.deepEqual(mergeLegacyLicenseState(legacyPath), { keys: 1, activations: 1, trials: 1 });
    assert.deepEqual(mergeLegacyLicenseState(legacyPath), { keys: 0, activations: 0, trials: 0 });
    assert.equal(
      (db.prepare("SELECT status FROM app_license_keys WHERE id = ?").get(licenseId) as { status: string }).status,
      "revoked",
    );
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM app_license_activations WHERE license_id = ?").get(licenseId) as { count: number }).count,
      1,
    );
    assert.equal(
      (db.prepare("SELECT ends_at FROM app_license_trials WHERE installation_hash = ?").get(installationHash) as { ends_at: string }).ends_at,
      "2026-01-31T00:00:00.000Z",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
