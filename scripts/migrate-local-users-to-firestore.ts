import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import Database from "better-sqlite3";
import { closeSync, openSync, writeFileSync } from "node:fs";
import path from "node:path";
import firebaseConfig from "../firebase-applet-config.json";
import { resolveSqliteDatabasePath } from "../src/utils/sqliteDatabasePath";

const requiredAcknowledgement = "I_VERIFIED_TARGET_AND_BACKUP";
const projectId = process.env.USERS_MIGRATION_PROJECT_ID?.trim();
const databaseId = process.env.USERS_MIGRATION_DATABASE_ID?.trim();
const acknowledgement = process.env.USERS_MIGRATION_ACK?.trim();
const backupPath = process.env.USERS_MIGRATION_BACKUP_PATH?.trim();
const apply = process.argv.includes("--apply");

function assertMigrationTarget() {
  if (!projectId || !databaseId) {
    throw new Error("Set USERS_MIGRATION_PROJECT_ID and USERS_MIGRATION_DATABASE_ID explicitly.");
  }
  if (projectId !== firebaseConfig.projectId || databaseId !== firebaseConfig.firestoreDatabaseId) {
    throw new Error("The confirmed target must exactly match this app's configured Firebase project and Firestore database.");
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("This migration refuses to run against a Firestore Emulator.");
  }
  if (apply && acknowledgement !== requiredAcknowledgement) {
    throw new Error(`Set USERS_MIGRATION_ACK=${requiredAcknowledgement} only after verifying the production target.`);
  }
  if (apply && !backupPath) {
    throw new Error("Set USERS_MIGRATION_BACKUP_PATH to a new, secure backup-file path before applying.");
  }
  if (process.env.FIRESTORE_STAGING_PROJECT_ID || process.env.FIRESTORE_STAGING_DATABASE_ID) {
    throw new Error("Staging Firestore overrides are configured; remove them before migrating production users.");
  }
}

function writeBackup(filePath: string, value: string): void {
  const absolutePath = path.resolve(filePath);
  const fileDescriptor = openSync(absolutePath, "wx", 0o600);
  try {
    writeFileSync(fileDescriptor, value, { encoding: "utf8" });
  } finally {
    closeSync(fileDescriptor);
  }
}

function normalizeFirestoreValue(value: unknown): unknown {
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (Array.isArray(value)) return value.map(normalizeFirestoreValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, normalizeFirestoreValue(child)]),
    );
  }
  return value;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function main() {
  assertMigrationTarget();
  const sourcePath = resolveSqliteDatabasePath();
  const source = new Database(sourcePath, { readonly: true, fileMustExist: true });
  const appName = "local-users-firestore-migration";
  const app = getApps().find(candidate => candidate.name === appName)
    ?? initializeApp({ credential: applicationDefault(), projectId }, appName);
  const firestore = getFirestore(app, databaseId);

  try {
    const localUsers = source.prepare("SELECT * FROM users ORDER BY id").all() as Array<Record<string, unknown>>;
    if (localUsers.length === 0) throw new Error("The local SQLite database contains no users.");
    if (localUsers.some(user => !Number.isSafeInteger(Number(user.id)) || Number(user.id) <= 0)) {
      throw new Error("The local users table contains an invalid user ID.");
    }

    const localUsernames = new Map<string, number>();
    for (const user of localUsers) {
      const username = String(user.username ?? "").trim().toLowerCase();
      if (!username) throw new Error(`Local user ${String(user.id)} has no username.`);
      const previousId = localUsernames.get(username);
      if (previousId !== undefined && previousId !== Number(user.id)) {
        throw new Error("The local users table contains duplicate usernames; resolve them before migration.");
      }
      localUsernames.set(username, Number(user.id));
    }

    const collection = firestore.collection("users");
    const remoteSnapshot = await collection.get();
    const remoteById = new Map(remoteSnapshot.docs.map(document => [document.id, document.data()]));
    const remoteByUsername = new Map<string, string>();
    for (const document of remoteSnapshot.docs) {
      const username = String(document.get("username") ?? "").trim().toLowerCase();
      if (username) {
        const previousId = remoteByUsername.get(username);
        if (previousId && previousId !== document.id) {
          throw new Error("The Firestore users collection contains duplicate usernames; resolve them before migration.");
        }
        remoteByUsername.set(username, document.id);
      }
    }

    const toCreate: Array<{ id: string; user: Record<string, unknown> }> = [];
    for (const user of localUsers) {
      const id = String(user.id);
      const username = String(user.username).trim().toLowerCase();
      const existing = remoteById.get(id);
      const usernameOwner = remoteByUsername.get(username);
      if (usernameOwner && usernameOwner !== id) {
        throw new Error(`A production account already uses local username ${String(user.username)} under a different record ID.`);
      }
      if (existing) {
        if (stableJson(normalizeFirestoreValue(existing)) !== stableJson(user)) {
          throw new Error(`Production user record ${id} differs from local data; refusing to overwrite it.`);
        }
        continue;
      }
      toCreate.push({ id, user });
    }

    console.log(JSON.stringify({
      mode: apply ? "apply" : "dry-run",
      projectId,
      databaseId,
      sourceDatabase: sourcePath,
      localAccountCount: localUsers.length,
      productionAccountCount: remoteSnapshot.size,
      accountsToCreate: toCreate.length,
      existingIdenticalAccounts: localUsers.length - toCreate.length,
      writesContainPasswordHashes: true,
    }, null, 2));

    if (!apply) return;

    writeBackup(backupPath!, JSON.stringify({
      exportedAt: new Date().toISOString(),
      projectId,
      databaseId,
      collection: "users",
      documents: remoteSnapshot.docs.map(document => ({ id: document.id, data: document.data() })),
    }, null, 2));

    for (let offset = 0; offset < toCreate.length; offset += 400) {
      const batch = firestore.batch();
      for (const { id, user } of toCreate.slice(offset, offset + 400)) {
        batch.create(collection.doc(id), user);
      }
      await batch.commit();
    }
    console.log("User records were migrated. Configure Cloud Run to import the users collection before testing login.");
  } finally {
    source.close();
    await firestore.terminate();
    await app.delete();
  }
}

main().catch(error => {
  console.error("Local-user migration stopped; inspect the target and backup requirements before retrying.");
  console.error(error instanceof Error ? error.message : "Unknown migration error.");
  process.exitCode = 1;
});
