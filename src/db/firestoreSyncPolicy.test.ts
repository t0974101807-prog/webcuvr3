import assert from "node:assert/strict";
import test from "node:test";
import {
  isFirestoreManualSyncEnabled,
  isFirestoreOutboundSyncEnabled,
  isFirestoreRealtimeSyncEnabled,
  isFirestoreRemoteResetEnabled,
  isFirestoreStartupImportEnabled,
  getFirestoreRealtimeSyncTables,
  getFirestoreStartupSyncTables,
} from "./firestoreSyncPolicy";

test("Firestore synchronization and remote reset are disabled by default", () => {
  const disabled = {};

  assert.equal(isFirestoreOutboundSyncEnabled(disabled), false);
  assert.equal(isFirestoreStartupImportEnabled(disabled), false);
  assert.equal(isFirestoreRealtimeSyncEnabled(disabled), false);
  assert.equal(isFirestoreRemoteResetEnabled(disabled), false);
  assert.equal(isFirestoreManualSyncEnabled("push", disabled), false);
  assert.equal(isFirestoreManualSyncEnabled("pull", disabled), false);
  assert.deepEqual(getFirestoreStartupSyncTables(["cases", "clients"], disabled), []);
});

test("each Firestore synchronization direction requires its explicit flag", () => {
  assert.equal(isFirestoreOutboundSyncEnabled({ FIRESTORE_OUTBOUND_SYNC: "true" }), true);
  assert.equal(isFirestoreStartupImportEnabled({
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
  }), true);
  assert.equal(isFirestoreRealtimeSyncEnabled({
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    FIRESTORE_REALTIME_SYNC: "true",
  }), true);
  assert.equal(isFirestoreManualSyncEnabled("push", { FIRESTORE_OUTBOUND_SYNC: "true" }), true);
  assert.equal(isFirestoreManualSyncEnabled("pull", {
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    FIRESTORE_REALTIME_SYNC: "true",
  }), true);
  assert.equal(isFirestoreRemoteResetEnabled({ FIRESTORE_ALLOW_REMOTE_RESET: "true" }), true);
  assert.deepEqual(getFirestoreStartupSyncTables(["cases", "clients"], {
    FIRESTORE_STARTUP_SYNC_TABLES: "cases, clients, cases",
  }), ["cases", "clients"]);
  assert.deepEqual(getFirestoreRealtimeSyncTables(["cases", "clients"], {
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    FIRESTORE_REALTIME_SYNC: "true",
    FIRESTORE_STARTUP_SYNC_TABLES: "clients",
  }), ["clients"]);
});

test("realtime listeners require an explicit table allowlist", () => {
  const enabled = {
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    FIRESTORE_REALTIME_SYNC: "true",
  };
  assert.deepEqual(getFirestoreRealtimeSyncTables(["cases", "clients"], enabled), []);
  assert.throws(
    () => getFirestoreRealtimeSyncTables(["cases", "clients"], {
      ...enabled,
      FIRESTORE_STARTUP_SYNC_TABLES: "cases,unknown",
    }),
    /Unsupported Firestore startup sync table\(s\): unknown/,
  );
});

test("remote reset cannot be enabled by ordinary outbound synchronization", () => {
  assert.equal(isFirestoreRemoteResetEnabled({ FIRESTORE_OUTBOUND_SYNC: "true" }), false);
});

test("startup imports reject collections outside the supported allowlist", () => {
  assert.throws(
    () => getFirestoreStartupSyncTables(["cases"], { FIRESTORE_STARTUP_SYNC_TABLES: "cases,unknown" }),
    /Unsupported Firestore startup sync table\(s\): unknown/,
  );
});

test("requires explicit direction and realtime flags before enabling listeners", () => {
  assert.equal(isFirestoreRealtimeSyncEnabled({ FIRESTORE_REALTIME_SYNC: "true" }), false);
  assert.equal(isFirestoreRealtimeSyncEnabled({
    FIRESTORE_STARTUP_SYNC_DIRECTION: "sqlite_to_firestore",
    FIRESTORE_REALTIME_SYNC: "true",
  }), false);
  assert.equal(isFirestoreRealtimeSyncEnabled({
    FIRESTORE_STARTUP_SYNC_DIRECTION: "firestore_to_sqlite",
    FIRESTORE_REALTIME_SYNC: "1",
  }), false);
});
