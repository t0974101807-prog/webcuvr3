import { getAdminFirestore } from "../firebaseAdmin";
import db from "./database";
import {
  isFirestoreOutboundSyncEnabled,
  isFirestoreRealtimeSyncEnabled,
  isFirestoreStartupImportEnabled,
  getFirestoreRealtimeSyncTables,
  getFirestoreStartupSyncTables,
} from "./firestoreSyncPolicy";
import { applyFirestoreRecordChange } from "./recordFirestoreSync";
import { revokeDeletedUserSessions, revokeUserSessionsIfAuthorizationChanges } from "./userAuthorizationSync";
import { debugLog } from "../utils/logger";
import { 
  getLitigationDb, 
  getConsultationDb, 
  getRepresentationDb, 
  getComplianceDb, 
  getArbitrationDb 
} from "./DatabaseManager";

// Define the tables we want to sync
const TABLES_TO_SYNC = [
  "employees",
  "clients",
  "cases",
  "splits",
  "payrolls",
  "monthly_payrolls",
  "evaluations",
  "files",
  "case_text",
  "court_schedule",
  "tasks",
  "invoices",
  "audit_logs",
  "services",
  "legal_services",
  "team",
  "recruitment",
  "recruitment_benefits",
  "recruitment_process",
  "news",
  "legal_forms",
  "judgments",
  "precedents",
  "testimonials",
  "messages",
  "record_types",
  "erp_records",
  "legal_documents_history",
  "role_permissions",
  "record_messages",
  "live_messages",
  "users",
  "legal_documents",
  "offices",
  "contact_settings",
  "attendance",
  "report_unlock_requests",
  "system_events",
  "event_work_reports",
  "event_report_unlock_requests",
  "land_prices",
  "subdivision_limits",
  "land_documents",
  "hr_departments",
  "hr_positions",
  "hr_shifts",
  "hr_attendance",
  "hr_leave_requests",
  "hr_payrolls",
  "hr_contracts",
  "hr_insurance_events",
  "hr_equipment",
  "hr_training",
  "hr_recruitment",
  "hr_workflows",
  "hr_business_trips",
  "hr_overtimes",
  "settings",
  "ai_providers",
  "ai_models",
  "ai_logs",
  "payments",
  "payment_schedules",
  "payment_transactions",
  "payment_events",
  "receipts",
  "case_qr_tokens",
  "qc_rules",
  "qc_records",
  "finance_transactions",
  "company_assets",
  "company_debts",
  "tax_reports",
  "budget_plans",
  "salary_payment_orders",
  "voip_calls",
  "system_performance_metrics",
  "quality_assurance_evaluations",
  "gmail_accounts",
  "recycle_bin",
  
  // Isolated Domain Case Tables
  "litigation_cases",
  "consultation_cases",
  "representation_cases",
  "compliance_cases",
  "arbitration_cases"
];
const firestoreDb = getAdminFirestore();

const DEFAULT_STARTUP_SYNC_TABLES = [
  "cases",
  "erp_records",
  "clients",
  "users",
  "contact_settings",
  "services",
  "legal_services",
  "team",
  "recruitment",
  "news",
  "offices",
  "settings",
  "payments",
  "payment_schedules",
  "payment_transactions",
  "finance_transactions",
  "legal_documents",
  "recycle_bin"
];

const INITIAL_LOCAL_UPLOAD_ENABLED = process.env.FIRESTORE_INITIAL_LOCAL_UPLOAD === "true";

function getDbForTable(tableName: string) {
  if (tableName === "litigation_cases") return getLitigationDb();
  if (tableName === "consultation_cases") return getConsultationDb();
  if (tableName === "representation_cases") return getRepresentationDb();
  if (tableName === "compliance_cases") return getComplianceDb();
  if (tableName === "arbitration_cases") return getArbitrationDb();
  return db;
}

function applyFirestoreSnapshotMutation<T>(mutation: () => T): T {
  const wasSyncingFromFirestore = (db as any).isSyncingFromFirestore;
  (db as any).isSyncingFromFirestore = true;
  try {
    return mutation();
  } finally {
    (db as any).isSyncingFromFirestore = wasSyncingFromFirestore;
  }
}

/**
 * Synchronizes the SQLite database with data from Firestore on startup.
 */
export async function syncFromFirestore(): Promise<{ status: "synced" } | { status: "local-fallback"; reason: string }> {
  if (!isFirestoreStartupImportEnabled()) {
    debugLog("[Firestore] Inbound sync is disabled; SQLite remains authoritative.");
    return { status: "local-fallback", reason: "Firestore startup import is disabled." };
  }
  if (!firestoreDb) {
    console.warn("[Firestore] Cloud sync is disabled because Firestore is unavailable. Local SQLite remains active.");
    return { status: "local-fallback", reason: "Firestore Admin credentials are unavailable." };
  }
  debugLog("=== STARTING FIRESTORE TO SQLITE SYNC ===");
  (db as any).isSyncingFromFirestore = true;
  const failedTables = new Set<string>();
  let fallbackReason = "";
  let configuredTables: string[];
  try {
    configuredTables = getFirestoreStartupSyncTables(TABLES_TO_SYNC);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Invalid Firestore startup sync configuration.";
    console.error("[Firestore] Invalid startup sync configuration:", reason);
    (db as any).isSyncingFromFirestore = false;
    return { status: "local-fallback", reason };
  }
  const startupTables = new Set(configuredTables.length ? configuredTables : DEFAULT_STARTUP_SYNC_TABLES);
  try {
    for (const tableName of startupTables) {
      try {
        const targetDb = getDbForTable(tableName);
        const colRef = firestoreDb.collection(tableName);
        
        let queryRef: any = colRef;
        if (tableName === "system_performance_metrics") {
          queryRef = colRef.limit(50);
        } else if (tableName === "ai_logs" || tableName === "audit_logs") {
          queryRef = colRef.limit(50);
        }
        
        const snapshot = await queryRef.get();
        if (!snapshot.empty) {
          debugLog(`Syncing table "${tableName}" from Firestore: found ${snapshot.size} records.`);
          
          // Limited snapshots must never be treated as a complete collection.
          const skipDeleteTables = [
            "cases",
            "erp_records",
            "recycle_bin",
            "litigation_cases",
            "consultation_cases",
            "representation_cases",
            "compliance_cases",
            "arbitration_cases",
            "audit_logs",
            "users",
            "contact_settings",
            "ai_logs",
            "system_performance_metrics"
          ];
          if (tableName === "contact_settings") {
            const insertStmt = targetDb.prepare("INSERT OR IGNORE INTO contact_settings (key, value) VALUES (?, ?)");
            const cloudValues = new Map<string, any>();
            for (const fireDoc of snapshot.docs) {
              const key = fireDoc.id;
              if (key === "ai_api_key") {
                await firestoreDb.collection(tableName).doc(key).delete();
                continue;
              }
              const data = fireDoc.data() as any;
              cloudValues.set(key, data.value);
              insertStmt.run(key, data.value);
            }
            const localRows = (targetDb.prepare("SELECT key, value FROM contact_settings").all() as any[])
              .filter((row) => row.key !== "ai_api_key");
            for (const row of localRows) {
              if (cloudValues.get(row.key) !== row.value) {
                await syncToFirestore("contact_settings", row.key, { value: row.value });
              }
            }
          } else {
            const info = targetDb.prepare(`PRAGMA table_info("${tableName}")`).all() as Array<{ name: string }>;
            const validColumns = info.map((column) => column.name);
            if (validColumns.length === 0) {
              throw new Error(`SQLite table "${tableName}" does not exist.`);
            }
            const importSnapshot = targetDb.transaction(() => {
              if (!skipDeleteTables.includes(tableName)) {
                targetDb.prepare(`DELETE FROM ${tableName}`).run();
              }
              for (const fireDoc of snapshot.docs) {
                const data = fireDoc.data() as Record<string, any>;
                if (validColumns.includes("id") && (data.id === undefined || data.id === null)) {
                  data.id = fireDoc.id;
                }
                const keys = Object.keys(data).filter((key) => key !== "rowid" && validColumns.includes(key));
                if (keys.length === 0) {
                  throw new Error(`Firestore document ${fireDoc.id} has no fields compatible with SQLite table "${tableName}".`);
                }

                const columns = keys.join(", ");
                const placeholders = keys.map(() => "?").join(", ");
                const values = keys.map((key) => {
                  const value = data[key];
                  if (value === null || value === undefined) return null;
                  if (typeof value === "boolean") return value ? 1 : 0;
                  if (typeof value === "object") return JSON.stringify(value);
                  return value;
                });
                if (tableName === "users") {
                  revokeUserSessionsIfAuthorizationChanges(targetDb, data.id, data);
                }
                const insertQuery = `INSERT OR REPLACE INTO ${tableName} (${columns}) VALUES (${placeholders})`;
                targetDb.prepare(insertQuery).run(...values);
              }
            });
            importSnapshot();
          }
        } else if (INITIAL_LOCAL_UPLOAD_ENABLED || process.env.FIRESTORE_SEED_EMPTY_COLLECTIONS === "true") {
          debugLog(`No records found in Firestore for "${tableName}". Seeding from local SQLite as explicitly configured.`);
          try {
            if (tableName === "contact_settings") {
              const localRows = (targetDb.prepare(`SELECT * FROM contact_settings`).all() as any[])
                .filter((row) => row.key !== "ai_api_key");
              for (const row of localRows) {
                if (!await syncToFirestore("contact_settings", row.key, { value: row.value })) {
                  failedTables.add(tableName);
                }
              }
            } else {
              const localRows = targetDb.prepare(`SELECT * FROM ${tableName}`).all() as any[];
              for (const row of localRows) {
                let docId = row.id;
                if (tableName === "role_permissions") docId = row.role;
                else if (docId === undefined || docId === null) docId = row.rowid ? `row_${row.rowid}` : undefined;
                
                if (docId !== undefined && docId !== null) {
                  if (!await syncToFirestore(tableName, docId, row)) {
                    failedTables.add(tableName);
                  }
                }
              }
            }
          } catch (uploadErr: any) {
            failedTables.add(tableName);
            console.error(`Error uploading default seeded local data for "${tableName}" to Firestore:`, uploadErr.message);
          }
        } else {
          console.info(`Firestore collection "${tableName}" is empty; leaving local SQLite data unchanged.`);
        }
      } catch (tableErr: any) {
        if (isQuotaError(tableErr)) {
          firestoreQuotaBlocked = true;
          fallbackReason = `Firestore quota exhausted while syncing "${tableName}".`;
          console.warn(`Firestore quota exceeded while syncing table "${tableName}". Reverting to local SQLite cache.`);
          break;
        } else {
          failedTables.add(tableName);
          console.error(`Error syncing table "${tableName}" from Firestore:`, tableErr.message);
        }
      }
    }
    if (failedTables.size > 0) {
      return {
        status: "local-fallback",
        reason: `Firestore sync failed for: ${[...failedTables].join(", ")}.`,
      };
    }
    if (firestoreQuotaBlocked) {
      return { status: "local-fallback", reason: fallbackReason || "Firestore quota exhausted." };
    }
    debugLog("=== FIRESTORE TO SQLITE SYNC COMPLETED SUCCESSFULLY ===");
    return { status: "synced" };
  } catch (err: any) {
    if (isQuotaError(err)) {
      firestoreQuotaBlocked = true;
      console.warn("Firestore quota exceeded during Firestore -> SQLite sync. Running on local SQLite engine.");
      return { status: "local-fallback", reason: "Firestore quota exhausted." };
    } else {
      console.error("CRITICAL: Error during Firestore -> SQLite sync:", err.message);
      throw err;
    }
  } finally {
    (db as any).isSyncingFromFirestore = false;
  }
}

/**
 * Syncs a single record of a table to Firestore.
 */
export async function syncToFirestore(tableName: string, id: string | number, data: any) {
  if (!isFirestoreOutboundSyncEnabled()) return;
  if (tableName.startsWith("chat_")) return;
  if (tableName === "system_performance_metrics" || firestoreQuotaBlocked || process.env.NODE_ENV === "test" || !firestoreDb || !isFirestoreOutboundSyncEnabled()) return;
  try {
    const docRef = firestoreDb!.collection(tableName).doc(String(id));
    const cleanedData: any = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && typeof v !== "function" && v !== null) {
        cleanedData[k] = v;
      } else if (v === null) {
        cleanedData[k] = null;
      }
    }
    // Ensure the ID is part of the document
    cleanedData.id = id;

    // Normalize deleted / is_deleted flags for consistent Firestore querying
    if (cleanedData.is_deleted !== undefined || cleanedData.deleted !== undefined) {
      const isDel = Boolean(
        cleanedData.is_deleted === 1 ||
        cleanedData.is_deleted === true ||
        cleanedData.deleted === 1 ||
        cleanedData.deleted === true
      );
      cleanedData.deleted = isDel;
      cleanedData.is_deleted = isDel ? 1 : 0;
      if (isDel && (!cleanedData.status || cleanedData.status !== "TRASHED")) {
        cleanedData.status = "TRASHED";
      }
    }

    if (tableName === "recycle_bin") {
      cleanedData.deleted = true;
      cleanedData.is_deleted = 1;
      cleanedData.status = "TRASHED";
      if (typeof cleanedData.data === "string") {
        try {
          const parsed = JSON.parse(cleanedData.data);
          if (parsed && typeof parsed === "object") {
            if (parsed.title || parsed.name) cleanedData.title = parsed.title || parsed.name;
            if (parsed.client) cleanedData.client = parsed.client;
            if (parsed.mainAssignee) cleanedData.mainAssignee = parsed.mainAssignee;
            if (parsed.category || parsed.practice_area) cleanedData.category = parsed.category || parsed.practice_area;
            if (parsed.feeAmount || parsed.revenue) cleanedData.feeAmount = Number(parsed.feeAmount || parsed.revenue || 0);
          }
        } catch (e) {}
      }
    } else if (typeof cleanedData.data === "string") {
      try {
        const parsed = JSON.parse(cleanedData.data);
        if (parsed && typeof parsed === "object") {
          if (tableName === "erp_records") {
            for (const field of ["mainAssignee", "partner", "relatedStaff"]) {
              if (parsed[field] !== undefined) cleanedData[field] = parsed[field];
            }
          }
          if (parsed.deleted !== undefined || parsed.is_deleted !== undefined || parsed.status === "TRASHED") {
            const isDel = Boolean(
              parsed.deleted === true ||
              parsed.deleted === 1 ||
              parsed.is_deleted === true ||
              parsed.is_deleted === 1 ||
              parsed.status === "TRASHED"
            );
            cleanedData.deleted = isDel;
            cleanedData.is_deleted = isDel ? 1 : 0;
            if (isDel) cleanedData.status = "TRASHED";
          }
        }
      } catch (e) {}
    }
    
    await docRef.set(cleanedData);
    debugLog(`Successfully persisted ${tableName}/${id} to Firestore.`);
  } catch (err: any) {
    if (isQuotaError(err)) {
      firestoreQuotaBlocked = true;
      queueFirestoreOperation(tableName, id, "upsert", data, err);
      console.warn("[Firestore] Quota exhausted. Disabling further cloud writes for this process and continuing with local SQLite.");
      return true;
    }
    queueFirestoreOperation(tableName, id, "upsert", data, err);
    console.error(`Error saving ${tableName}/${id} to Firestore:`, err.message);
    return false;
  }
}

/**
 * Syncs a row from SQLite to Firestore by fetching its latest state.
 */
export async function syncRowToFirestore(tableName: string, id: string | number) {
  if (tableName.startsWith("chat_")) return;
  try {
    const targetDb = getDbForTable(tableName);
    const row = targetDb.prepare(`SELECT * FROM ${tableName} WHERE id = ?`).get(id) as any;
    if (row) {
      await syncToFirestore(tableName, id, row);
    }
  } catch (err: any) {
    console.error(`Error fetching row ${id} of ${tableName} for Firestore sync:`, err.message);
  }
}

/**
 * Deletes a record from Firestore.
 */
export async function deleteFromFirestore(tableName: string, id: string | number) {
  if (!isFirestoreOutboundSyncEnabled()) return;
  if (tableName.startsWith("chat_")) return;
  if (firestoreQuotaBlocked || process.env.NODE_ENV === "test" || !firestoreDb || !isFirestoreOutboundSyncEnabled()) return;
  try {
    const docRef = firestoreDb!.collection(tableName).doc(String(id));
    await docRef.delete();
    debugLog(`Successfully deleted ${tableName}/${id} from Firestore.`);
  } catch (err: any) {
    if (isQuotaError(err)) {
      firestoreQuotaBlocked = true;
      queueFirestoreOperation(tableName, id, "delete", undefined, err);
      console.warn("[Firestore] Quota exhausted. Disabling further cloud deletes for this process.");
      return;
    }
    queueFirestoreOperation(tableName, id, "delete", undefined, err);
    console.error(`Error deleting ${tableName}/${id} from Firestore:`, err.message);
  }
}

/**
 * Deletes only documents explicitly marked as seeded mock data.
 * User and operational records are never removed by this helper.
 */
export async function clearAllFirestoreCollections(): Promise<number> {
  if (!firestoreDb) {
    console.warn("[Firestore] Database is in mock fallback mode. Skipping Firestore collections clearing.");
    return 0;
  }
  let deletedCount = 0;
  for (const tableName of TABLES_TO_SYNC) {
    try {
      const snapshot = await firestoreDb.collection(tableName).get();
      const seededDocs = snapshot.docs.filter((document) => {
        const data = document.data();
        if (data.is_seed === true || data.is_seed === 1) return true;
        if (data.data && typeof data.data === "object") {
          return data.data.is_seed === true || data.data.is_seed === 1;
        }
        if (typeof data.data === "string") {
          try {
            const parsed = JSON.parse(data.data);
            return parsed?.is_seed === true || parsed?.is_seed === 1;
          } catch {
            return false;
          }
        }
        return false;
      });
      await Promise.all(seededDocs.map((document) => document.ref.delete()));
      deletedCount += seededDocs.length;
    } catch (error: any) {
      console.error(`[Firestore] Failed to clear seeded documents from "${tableName}":`, error.message);
    }
  }
  return deletedCount;
}

export async function clearSeededFirestoreDocuments(): Promise<number> {
  return clearAllFirestoreCollections();
}

type FirestoreRealtimeChangeNotifier = (tableName: string, action: "upsert" | "delete") => void;

let activeListeners = new Map<string, () => void>();
let firestoreQuotaBlocked = false;
let realtimeSyncInitialized = false;
let realtimeChangeNotifier: FirestoreRealtimeChangeNotifier | undefined;

export function getFirestoreSyncStatus() {
  return {
    status: !firestoreDb ? "unavailable" : firestoreQuotaBlocked ? "degraded" : "available",
    quotaBlocked: firestoreQuotaBlocked,
    startupImportEnabled: isFirestoreStartupImportEnabled(),
    realtimeSyncEnabled: isFirestoreRealtimeSyncEnabled(),
    outboundSyncEnabled: isFirestoreOutboundSyncEnabled(),
    syncing: realtimeSyncInitialized || Boolean((db as any).isSyncingFromFirestore)
  } as const;
}

export function stopRealTimeSync() {
  for (const unsub of activeListeners.values()) {
    try {
      unsub();
    } catch (e) {
      console.warn("[RealTimeSync] Failed to unsubscribe listener:", e);
    }
  }
  activeListeners.clear();
  realtimeSyncInitialized = false;
}

const isQuotaError = (err: any) => {
  const message = String(err?.message || err || "");
  return /quota|resource.?exhausted|rate.?limit/i.test(message);
};

function queueFirestoreOperation(tableName: string, id: string | number, operation: "upsert" | "delete", payload?: any, error?: any) {
  try {
    db.prepare(`INSERT INTO firestore_sync_outbox (table_name, record_id, operation, payload, created_at, attempts, last_error)
      VALUES (?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT(table_name, record_id) DO UPDATE SET operation = excluded.operation, payload = excluded.payload, last_error = excluded.last_error`)
      .run(tableName, String(id), operation, payload === undefined ? null : JSON.stringify(payload), new Date().toISOString(), String(error?.message || error || "").slice(0, 500));
  } catch (queueError: any) {
    console.error(`[Firestore] Failed to queue ${operation} ${tableName}/${id}:`, queueError.message);
  }
}

export async function flushFirestoreSyncOutbox(): Promise<number> {
  if (!firestoreDb || !isFirestoreOutboundSyncEnabled()) return 0;
  const pending = db.prepare("SELECT * FROM firestore_sync_outbox ORDER BY id ASC LIMIT 100").all() as any[];
  let flushed = 0;
  for (const item of pending) {
    try {
      const ref = firestoreDb.collection(item.table_name).doc(String(item.record_id));
      if (item.operation === "delete") await ref.delete();
      else await ref.set(JSON.parse(item.payload || "{}"));
      db.prepare("DELETE FROM firestore_sync_outbox WHERE id = ?").run(item.id);
      flushed++;
    } catch (err: any) {
      db.prepare("UPDATE firestore_sync_outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?").run(String(err?.message || err).slice(0, 500), item.id);
      if (isQuotaError(err)) {
        firestoreQuotaBlocked = true;
        console.warn(`[Firestore] Quota exhausted while flushing queued ${item.operation} for ${item.table_name}/${item.record_id}.`);
        break;
      }
      console.error(`[Firestore] Failed to flush queued ${item.operation} for ${item.table_name}/${item.record_id}:`, err.message);
    }
  }
  return flushed;
}

export async function retryFirestoreSync(notifyChange?: FirestoreRealtimeChangeNotifier): Promise<void> {
  if (notifyChange) realtimeChangeNotifier = notifyChange;
  if (!firestoreDb || (!isFirestoreOutboundSyncEnabled() && !isFirestoreRealtimeSyncEnabled())) return;
  firestoreQuotaBlocked = false;
  if (isFirestoreOutboundSyncEnabled()) await flushFirestoreSyncOutbox();
  if (!firestoreQuotaBlocked && isFirestoreRealtimeSyncEnabled()) startRealTimeSync();
}

/**
 * Starts persistent, server-side onSnapshot real-time sync with Firestore.
 */
export function startRealTimeSync(notifyChange?: FirestoreRealtimeChangeNotifier) {
  if (notifyChange) realtimeChangeNotifier = notifyChange;
  if (!isFirestoreRealtimeSyncEnabled()) {
    console.info("[RealTimeSync] Firestore listeners disabled by configuration.");
    return;
  }
  if (!firestoreDb) {
    debugLog("[RealTimeSync] Firebase Admin credentials are unavailable. Real-time sync listener disabled.");
    return;
  }
  if (firestoreQuotaBlocked) {
    console.warn("[RealTimeSync] Firestore quota is exhausted. Cloud listeners remain disabled; local SQLite and Socket.IO stay active.");
    return;
  }
  if (realtimeSyncInitialized) {
    debugLog("[RealTimeSync] Listener set is already active; skipping duplicate startup.");
    return;
  }

  debugLog("=== STARTING SERVER-SIDE REAL-TIME SYNC WITH FIRESTORE ===");
  
  // Unsubscribe from any active listeners first
  stopRealTimeSync();

  let tablesToListen: string[];
  try {
    tablesToListen = getFirestoreRealtimeSyncTables(TABLES_TO_SYNC);
  } catch (error) {
    console.error("[RealTimeSync] Invalid Firestore real-time table allowlist:", error);
    return;
  }
  if (tablesToListen.length === 0) {
    console.info("[RealTimeSync] No Firestore real-time table allowlist configured; listeners remain disabled.");
    return;
  }

  realtimeSyncInitialized = true;

  for (const tableName of tablesToListen) {
    try {
      const targetDb = getDbForTable(tableName);
      const colRef = firestoreDb.collection(tableName);
      let isInitialSnapshot = true;

      if (activeListeners.has(tableName)) {
        try {
          activeListeners.get(tableName)!();
        } catch (e) {
          console.warn(`[RealTimeSync] Existing listener cleanup failed for ${tableName}:`, e);
        }
        activeListeners.delete(tableName);
      }
      
      const unsubscribe = colRef.onSnapshot((snapshot) => {
        // Prevent processing if this was triggered during initial boot sync to avoid race conditions
        if ((db as any).isSyncingFromFirestore) return;

        const initialSnapshot = isInitialSnapshot;
        isInitialSnapshot = false;

        snapshot.docChanges().forEach((change) => {
          const docId = change.doc.id;
          const data = change.doc.data();

          if (tableName === "erp_records") {
            try {
              const applied = applyFirestoreRecordChange(change.type, docId, data, initialSnapshot);
              if (applied) {
                debugLog(`[RealTimeSync] Applied ${change.type} for domain record ${docId}`);
              }
            } catch (err: any) {
              console.error(`[RealTimeSync] Failed to apply domain record ${docId}:`, err.message);
            }
          }

          if (change.type === "added" || change.type === "modified") {
            let validColumns: string[] = [];
            try {
              const info = targetDb.prepare(`PRAGMA table_info("${tableName}")`).all() as Array<{ name: string }>;
              validColumns = info.map(col => col.name);
            } catch (error) {
              console.error(`[RealTimeSync] Failed to inspect local schema for "${tableName}":`, error);
              return;
            }
            if (validColumns.length === 0) {
              console.error(`[RealTimeSync] Local table "${tableName}" is unavailable; skipping Firestore update.`);
              return;
            }

            const keys = Object.keys(data).filter(k => k !== "rowid" && validColumns.includes(k));
            if (keys.length > 0) {
              const quoteIdentifier = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`;
              const columns = keys.map(quoteIdentifier).join(", ");
              const placeholders = keys.map(() => "?").join(", ");
              const values = keys.map(k => {
                const val = data[k];
                if (val === null || val === undefined) return null;
                if (typeof val === "boolean") return val ? 1 : 0;
                if (typeof val === "object") return JSON.stringify(val);
                return val;
              });

              const queryStr = `INSERT OR REPLACE INTO ${quoteIdentifier(tableName)} (${columns}) VALUES (${placeholders})`;
              try {
                if (tableName === "users") {
                  revokeUserSessionsIfAuthorizationChanges(targetDb, data.id ?? docId, data);
                }
                applyFirestoreSnapshotMutation(() => targetDb.prepare(queryStr).run(...values));
                debugLog(`[RealTimeSync] Synced addition/modification for ${tableName}/${docId}`);
                if (!initialSnapshot) notifyRealtimeChange(tableName, "upsert");
              } catch (err: any) {
                console.error(`[RealTimeSync] Error inserting row ${docId} into ${tableName}:`, err.message);
              }
            }
          } else if (change.type === "removed") {
            // Delete from local SQLite
            try {
              const quoteIdentifier = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`;
              const idColumn = tableName === "role_permissions" ? "role" : "id";
              const deleteQuery = `DELETE FROM ${quoteIdentifier(tableName)} WHERE ${quoteIdentifier(idColumn)} = ?`;
              if (tableName === "users") revokeDeletedUserSessions(targetDb, docId);
              const result = applyFirestoreSnapshotMutation(() => targetDb.prepare(deleteQuery).run(docId));
              debugLog(`[RealTimeSync] Synced removal of ${tableName}/${docId}`);
              if (!initialSnapshot && result.changes > 0) notifyRealtimeChange(tableName, "delete");
            } catch (err: any) {
              console.error(`[RealTimeSync] Error deleting row ${docId} from ${tableName}:`, err.message);
            }
          }
        });
      }, (err) => {
        if (isQuotaError(err)) {
          firestoreQuotaBlocked = true;
          console.warn(`[RealTimeSync] Firestore quota exceeded for real-time listener on "${tableName}". Real-time updates paused.`);
        } else {
          console.error(`[RealTimeSync] Error in real-time listener for "${tableName}":`, err.message);
        }
      });

      activeListeners.set(tableName, unsubscribe);
    } catch (err: any) {
      console.error(`[RealTimeSync] Failed to initialize real-time sync for "${tableName}":`, err.message);
    }
  }

  function notifyRealtimeChange(tableName: string, action: "upsert" | "delete") {
    try {
      realtimeChangeNotifier?.(tableName, action);
    } catch (error) {
      console.error(`[RealTimeSync] Failed to notify clients about ${tableName} ${action}:`, error);
    }
  }
}
