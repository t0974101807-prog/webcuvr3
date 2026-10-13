type FirestoreSyncEnvironment = {
  FIRESTORE_OUTBOUND_SYNC?: string;
  FIRESTORE_STARTUP_SYNC_DIRECTION?: string;
  FIRESTORE_REALTIME_SYNC?: string;
};

export type FirestoreManualSyncDirection = "push" | "pull";

export function isFirestoreOutboundSyncEnabled(
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return environment.FIRESTORE_OUTBOUND_SYNC === "true";
}

export function isFirestoreStartupImportEnabled(
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return environment.FIRESTORE_STARTUP_SYNC_DIRECTION === "firestore_to_sqlite";
}

export function isFirestoreRealtimeSyncEnabled(
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return isFirestoreStartupImportEnabled(environment)
    && environment.FIRESTORE_REALTIME_SYNC === "true";
}

export function isFirestoreManualSyncEnabled(
  direction: FirestoreManualSyncDirection,
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return direction === "push"
    ? isFirestoreOutboundSyncEnabled(environment)
    : isFirestoreRealtimeSyncEnabled(environment);
}
