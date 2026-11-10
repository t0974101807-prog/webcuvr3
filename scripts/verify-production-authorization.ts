import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import firebaseConfig from "../firebase-applet-config.json";

type PermissionRow = Record<string, number | string | null> & { role: string };

function normalizePermission(value: unknown): number | string {
  if (value === true || value === 1 || value === "1") return 1;
  if (value === false || value === 0 || value === "0" || value == null) return 0;
  return String(value);
}

function assertProductionTarget() {
  const projectId = process.env.AUTHORIZATION_AUDIT_PROJECT_ID?.trim();
  const databaseId = process.env.AUTHORIZATION_AUDIT_DATABASE_ID?.trim();
  if (process.env.AUTHORIZATION_AUDIT_PRODUCTION_ACK !== "true") {
    throw new Error("Set AUTHORIZATION_AUDIT_PRODUCTION_ACK=true only after confirming the read-only production audit.");
  }
  if (!projectId || !databaseId) {
    throw new Error("Set AUTHORIZATION_AUDIT_PROJECT_ID and AUTHORIZATION_AUDIT_DATABASE_ID explicitly.");
  }
  if (projectId !== firebaseConfig.projectId || databaseId !== firebaseConfig.firestoreDatabaseId) {
    throw new Error("The requested target does not match the Firebase project/database confirmed for this application.");
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Production authorization verification refuses to run against a Firestore Emulator.");
  }
  return { projectId, databaseId };
}

async function main() {
  const { projectId, databaseId } = assertProductionTarget();
  const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "production-authz-baseline-"));
  const appName = "production-authorization-readonly-audit";
  let sourceDb: typeof import("../src/db/database").default | undefined;
  let firestore: ReturnType<typeof getFirestore> | undefined;
  let app: ReturnType<typeof initializeApp> | undefined;

  try {
    process.env.NODE_ENV = "test";
    process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
    process.env.SESSION_SECRET = randomBytes(32).toString("hex");
    process.env.SQLITE_DATA_DIR = isolatedRoot;
    process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "baseline.sqlite");
    const databaseModule = await import("../src/db/database");
    sourceDb = databaseModule.default;
    sourceDb.isSyncingFromFirestore = true;

    const baselineRows = sourceDb.prepare("SELECT * FROM role_permissions ORDER BY role").all() as PermissionRow[];
    const permissionColumns = (sourceDb.prepare("PRAGMA table_info(role_permissions)").all() as Array<{ name: string }>)
      .map(({ name }) => name)
      .filter((name) => name !== "role");

    app = getApps().find((candidate) => candidate.name === appName)
      ?? initializeApp({ credential: applicationDefault(), projectId }, appName);
    firestore = getFirestore(app, databaseId);

    const roleSnapshot = await firestore.collection("role_permissions").get();
    const productionRows: PermissionRow[] = roleSnapshot.docs.map((document) => {
      const data = document.data();
      const row: PermissionRow = { role: String(data.role ?? document.id) };
      for (const column of permissionColumns) {
        const value = data[column];
        row[column] = value === undefined || value === null ? null : String(value);
      }
      return row;
    }).sort((left, right) => left.role.localeCompare(right.role));

    const users = firestore.collection("users");
    const totalAccounts = (await users.count().get()).data().count;
    const accountCounts: Record<string, number> = {};
    for (const accountType of ["INTERNAL", "CUSTOMER", "PARTNER"]) {
      accountCounts[accountType] = (await users.where("account_type", "==", accountType).count().get()).data().count;
    }
    accountCounts.UNCLASSIFIED_OR_LEGACY = totalAccounts
      - Object.values(accountCounts).reduce((sum, count) => sum + count, 0);

    const baselineByRole = new Map(baselineRows.map((row) => [row.role, row]));
    const productionByRole = new Map(productionRows.map((row) => [row.role, row]));
    const roleNames = new Set([...baselineByRole.keys(), ...productionByRole.keys()]);
    const differences: Array<{ role: string; kind: string; columns?: string[] }> = [];
    for (const role of [...roleNames].sort()) {
      const baseline = baselineByRole.get(role);
      const production = productionByRole.get(role);
      if (!baseline || !production) {
        differences.push({ role, kind: baseline ? "missing_in_production" : "production_only_role" });
        continue;
      }
      const columns = permissionColumns.filter((column) =>
        normalizePermission(baseline[column]) !== normalizePermission(production[column])
      );
      if (columns.length) differences.push({ role, kind: "permission_mismatch", columns });
    }

    console.log(JSON.stringify({
      readOnly: true,
      projectId,
      databaseId,
      permissionRows: productionRows,
      accountCounts: { total: totalAccounts, ...accountCounts },
      baselineRoleCount: baselineRows.length,
      productionRoleCount: productionRows.length,
      matchesSourceBaseline: differences.length === 0,
      differences,
    }, null, 2));
    if (differences.length) process.exitCode = 2;
  } finally {
    if (firestore) await firestore.terminate();
    if (app) await app.delete();
    if (sourceDb?.open) sourceDb.close();
    rmSync(isolatedRoot, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code: unknown }).code)
    : undefined;
  console.error("Production authorization verification failed; no data was written.");
  console.error(code ? `Error code: ${code}` : error instanceof Error ? error.message : "Unknown verification error.");
  process.exitCode = 1;
});
