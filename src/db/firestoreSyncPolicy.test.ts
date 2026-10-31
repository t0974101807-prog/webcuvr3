import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isFirestoreManualSyncEnabled,
  isFirestoreOutboundSyncEnabled,
  isFirestoreRealtimeSyncEnabled,
  isFirestoreStartupImportEnabled,
} from "./firestoreSyncPolicy";

test("keeps manual cloud pushes and imports disabled until their direction is explicitly enabled", () => {
  assert.equal(isFirestoreManualSyncEnabled("push", {}), false);
  assert.equal(isFirestoreManualSyncEnabled("pull", {}), false);
  assert.equal(isFirestoreManualSyncEnabled("push", { FIRESTORE_OUTBOUND_SYNC: "true" }), true);
  assert.equal(
    isFirestoreManualSyncEnabled("pull", {
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
      FIRESTORE_REALTIME_SYNC: "true",
    }),
    true
  );
  assert.equal(
    isFirestoreManualSyncEnabled("pull", {
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    }),
    false
  );
});

test("keeps Firestore writes disabled until the local data has been backed up and reconciled", () => {
  assert.equal(isFirestoreOutboundSyncEnabled({}), false);
  assert.equal(isFirestoreOutboundSyncEnabled({ FIRESTORE_OUTBOUND_SYNC: "false" }), false);
  assert.equal(isFirestoreOutboundSyncEnabled({ FIRESTORE_OUTBOUND_SYNC: "true" }), true);
});

test("keeps Firestore imports disabled by default so SQLite remains authoritative", () => {
  assert.equal(isFirestoreStartupImportEnabled({}), false);
});

test("does not enable Firestore startup import with only the realtime flag", () => {
  assert.equal(isFirestoreStartupImportEnabled({ FIRESTORE_REALTIME_SYNC: "true" }), false);
});

test("allows a one-time Firestore import only with explicit cloud-to-SQLite direction", () => {
  assert.equal(
    isFirestoreStartupImportEnabled({
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    }),
    true
  );
});

test("enables Firestore listeners only when direction and realtime are explicitly enabled", () => {
  assert.equal(
    isFirestoreRealtimeSyncEnabled({
      FIRESTORE_STARTUP_SYNC_DIRECTION: "sqlite_to_firestore",
      FIRESTORE_REALTIME_SYNC: "true",
    }),
    false
  );
  assert.equal(
    isFirestoreRealtimeSyncEnabled({
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    }),
    false
  );
  assert.equal(
    isFirestoreRealtimeSyncEnabled({
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
      FIRESTORE_REALTIME_SYNC: "1",
    }),
    false
  );
  assert.equal(
    isFirestoreRealtimeSyncEnabled({
      FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
      FIRESTORE_REALTIME_SYNC: "true",
    }),
    true
  );
});
