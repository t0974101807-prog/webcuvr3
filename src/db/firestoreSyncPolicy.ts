type FirestoreSyncEnvironment = {
  FIRESTORE_OUTBOUND_SYNC?: string;
  FIRESTORE_STARTUP_SYNC_DIRECTION?: string;
  FIRESTORE_STARTUP_SYNC_TABLES?: string;
  FIRESTORE_REALTIME_SYNC?: string;
  FIRESTORE_ALLOW_REMOTE_RESET?: string;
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

export function getFirestoreStartupSyncTables(
  allowedTables: readonly string[],
  environment: FirestoreSyncEnvironment = process.env
): string[] {
  const configuredTables = environment.FIRESTORE_STARTUP_SYNC_TABLES;
  if (configuredTables === undefined) return [];

  const requestedTables = configuredTables.split(",").map(table => table.trim()).filter(Boolean);
  const unsupportedTables = requestedTables.filter(table => !allowedTables.includes(table));
  if (unsupportedTables.length > 0) {
    throw new Error(`Unsupported Firestore startup sync table(s): ${[...new Set(unsupportedTables)].join(", ")}`);
  }

  return [...new Set(requestedTables)];
}

export function isFirestoreRealtimeSyncEnabled(
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return isFirestoreStartupImportEnabled(environment)
    && environment.FIRESTORE_REALTIME_SYNC === "true";
}

export function getFirestoreRealtimeSyncTables(
  allowedTables: readonly string[],
  environment: FirestoreSyncEnvironment = process.env
): string[] {
  if (!isFirestoreRealtimeSyncEnabled(environment)) return [];
  return getFirestoreStartupSyncTables(allowedTables, environment);
}

export function isFirestoreRemoteResetEnabled(
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return environment.FIRESTORE_ALLOW_REMOTE_RESET === "true";
}

export function isFirestoreManualSyncEnabled(
  direction: FirestoreManualSyncDirection,
  environment: FirestoreSyncEnvironment = process.env
): boolean {
  return direction === "push"
    ? isFirestoreOutboundSyncEnabled(environment)
    : isFirestoreRealtimeSyncEnabled(environment);
}
