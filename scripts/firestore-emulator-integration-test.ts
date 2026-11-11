import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

await import("./firestore-rules-emulator-test.mjs");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "anh-duong-firestore-test-"));
process.env.SQLITE_DB_PATH = path.join(tempDir, "lawfirm.db");
process.env.SQLITE_DATA_DIR = path.join(tempDir, "data");
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.GCLOUD_PROJECT = "demo-anh-duong-rbac";
process.env.FIRESTORE_INITIAL_LOCAL_UPLOAD = "false";
process.env.FIRESTORE_STARTUP_SYNC_DIRECTION = "firestore_to_sqlite";
process.env.FIRESTORE_STARTUP_SYNC_TABLES = "cases";
process.env.FIRESTORE_OUTBOUND_SYNC = "true";
process.env.FIRESTORE_REALTIME_SYNC = "true";

const [firebaseAdmin, { default: db }, sync] = await Promise.all([
  import("../src/firebaseAdmin.ts"),
  import("../src/db/database.ts"),
  import("../src/db/firestore-sync.ts")
]);
const firestoreDb = firebaseAdmin.getAdminFirestore();
if (!firestoreDb) throw new Error("Firestore Admin did not connect to the Firestore Emulator.");

const caseId = `emulator-${randomUUID()}`;
const casesCollection = firestoreDb.collection("cases");

try {
  await casesCollection.doc(caseId).set({
    id: caseId,
    name: "Firestore emulator sync integration test",
    client: "Test-only",
    fee: 17
  });

  const initialSync = await sync.syncFromFirestore();
  assert.equal(initialSync.status, "synced");
  const importedCase = db.prepare("SELECT id, name, client, fee FROM cases WHERE id = ?").get(caseId);
  assert.deepEqual(importedCase, {
    id: caseId,
    name: "Firestore emulator sync integration test",
    client: "Test-only",
    fee: 17
  });

  const outboxId = `${caseId}-outbox`;
  db.prepare(`
    INSERT INTO firestore_sync_outbox (table_name, record_id, operation, payload, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run("cases", outboxId, "upsert", JSON.stringify({
    id: outboxId,
    name: "Queued emulator test",
    client: "Test-only",
    fee: 23
  }), new Date().toISOString());
  assert.equal(await sync.flushFirestoreSyncOutbox(), 1);
  assert.equal((await casesCollection.doc(outboxId).get()).data()?.name, "Queued emulator test");

  await sync.syncToFirestore("cases", `${caseId}-direct`, {
    name: "Direct helper test",
    client: "Test-only",
    fee: 29
  });
  assert.equal((await casesCollection.doc(`${caseId}-direct`).get()).data()?.fee, 29);

  const realtimeCaseId = `${caseId}-realtime`;
  sync.startRealTimeSync();
  await casesCollection.doc(realtimeCaseId).set({
    id: realtimeCaseId,
    name: "Realtime emulator test",
    client: "Test-only",
    fee: 31
  });

  const deadline = Date.now() + 10000;
  let realtimeCase: unknown;
  while (Date.now() < deadline) {
    realtimeCase = db.prepare("SELECT id, name FROM cases WHERE id = ?").get(realtimeCaseId);
    if (realtimeCase) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.deepEqual(realtimeCase, {
    id: realtimeCaseId,
    name: "Realtime emulator test"
  });
  const echoedRealtimeChanges = db.prepare(`
    SELECT COUNT(*) AS count
    FROM firestore_sync_outbox
    WHERE record_id IN (?, ?, ?)
  `).get(caseId, `${caseId}-direct`, realtimeCaseId) as { count: number };
  assert.equal(echoedRealtimeChanges.count, 0, "Firestore snapshot imports must not enqueue echo writes back to Firestore.");

  await sync.deleteFromFirestore("cases", `${caseId}-direct`);
  assert.equal((await casesCollection.doc(`${caseId}-direct`).get()).exists, false);
  console.log("Firebase Admin + SQLite sync/outbox/realtime integration checks passed against the Firestore Emulator.");
} finally {
  sync.stopRealTimeSync();
  db.close();
  const { DatabaseManager } = await import("../src/db/DatabaseManager.ts");
  DatabaseManager.closeAll();
  await firestoreDb.terminate();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
