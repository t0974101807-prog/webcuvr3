import {
  firestoreDb, collection, getDocs, doc, setDoc, deleteDoc,
  query, orderBy, limit, onSnapshot
} from "../firebaseAdmin";
import db from "./database";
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

const INITIAL_LOCAL_UPLOAD_ENABLED = process.env.FIRESTORE_INITIAL_LOCAL_UPLOAD === "true";

function getDbForTable(tableName: string) {
  if (tableName === "litigation_cases") return getLitigationDb();
  if (tableName === "consultation_cases") return getConsultationDb();
  if (tableName === "representation_cases") return getRepresentationDb();
  if (tableName === "compliance_cases") return getComplianceDb();
  if (tableName === "arbitration_cases") return getArbitrationDb();
  return db;
}

/**
 * Synchronizes the SQLite database with data from Firestore on startup.
 */
export async function syncFromFirestore(): Promise<{ status: "synced" } | { status: "local-fallback"; reason: string }> {
  console.log("=== STARTING FIRESTORE TO SQLITE SYNC ===");
  (db as any).isSyncingFromFirestore = true;
  const failedTables = new Set<string>();
  let fallbackReason = "";
  try {
    for (const tableName of TABLES_TO_SYNC) {
      try {
        const targetDb = getDbForTable(tableName);
        const colRef = collection(firestoreDb, tableName);
        
        let queryRef: any = colRef;
        if (tableName === "system_performance_metrics") {
          queryRef = query(colRef, limit(50));
        } else if (tableName === "ai_logs" || tableName === "audit_logs") {
          queryRef = query(colRef, limit(50));
        }
        
        const snapshot = await getDocs(queryRef);
        if (!snapshot.empty) {
          console.log(`Syncing table "${tableName}" from Firestore: found ${snapshot.size} records.`);
          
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
            "ai_logs",
            "system_performance_metrics"
          ];
          const importSnapshot = targetDb.transaction(() => {
            if (!skipDeleteTables.includes(tableName)) {
              targetDb.prepare(`DELETE FROM ${tableName}`).run();
            }
            if (tableName === "contact_settings") {
              const insertStmt = targetDb.prepare("INSERT OR REPLACE INTO contact_settings (key, value) VALUES (?, ?)");
              for (const fireDoc of snapshot.docs) {
                const data = fireDoc.data() as any;
                insertStmt.run(fireDoc.id, data.value);
              }
              return;
            }
            const info = targetDb.prepare(`PRAGMA table_info("${tableName}")`).all() as Array<{ name: string }>;
            const validColumns = info.map((column) => column.name);
            if (validColumns.length === 0) {
              throw new Error(`SQLite table "${tableName}" does not exist.`);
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
              const values = keys.map(k => {
                const val = data[k];
                if (val === null || val === undefined) return null;
                if (typeof val === "boolean") return val ? 1 : 0;
                if (typeof val === "object") {
                  return JSON.stringify(val);
                }
                return val;
              });
              
              const query = `INSERT OR REPLACE INTO ${tableName} (${columns}) VALUES (${placeholders})`;
              try {
                targetDb.prepare(query).run(...values);
              } catch (err: any) {
                throw new Error(`Error inserting Firestore document ${fireDoc.id} into "${tableName}": ${err.message}`);
              }
            }
          });
          importSnapshot();
        } else {
          if (!INITIAL_LOCAL_UPLOAD_ENABLED) {
            console.info(`[Firestore] Skipping initial local upload for empty collection "${tableName}". Set FIRESTORE_INITIAL_LOCAL_UPLOAD=true only during an intentional migration to an empty Firestore database.`);
            continue;
          }
          console.warn(`[Firestore] Initial local upload is enabled for empty collection "${tableName}".`);
          try {
            if (tableName === "contact_settings") {
              const localRows = targetDb.prepare(`SELECT * FROM contact_settings`).all() as any[];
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
      const failedTableList = [...failedTables].join(", ");
      throw new Error(`Firestore startup sync failed for table(s): ${failedTableList}`);
    }
    if (firestoreQuotaBlocked) {
      console.warn("=== FIRESTORE TO SQLITE SYNC STOPPED: quota exhausted; continuing with local SQLite ===");
      return { status: "local-fallback", reason: fallbackReason || "Firestore quota exhausted." };
    } else {
      console.log("=== FIRESTORE TO SQLITE SYNC COMPLETED SUCCESSFULLY ===");
      return { status: "synced" };
    }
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
export async function syncToFirestore(tableName: string, id: string | number, data: any): Promise<boolean> {
  if (tableName.startsWith("chat_") || tableName === "system_performance_metrics") return true;
  if (firestoreQuotaBlocked) {
    queueFirestoreOperation(tableName, id, "upsert", data, "Firestore sync paused after quota exhaustion.");
    return true;
  }
  try {
    const docRef = doc(firestoreDb, tableName, String(id));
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
    
    await setDoc(docRef, cleanedData);
    console.log(`Successfully persisted ${tableName}/${id} to Firestore.`);
    return true;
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
  if (tableName.startsWith("chat_")) return;
  if (firestoreQuotaBlocked) {
    queueFirestoreOperation(tableName, id, "delete", undefined, "Firestore sync paused after quota exhaustion.");
    return;
  }
  try {
    const docRef = doc(firestoreDb, tableName, String(id));
    await deleteDoc(docRef);
    console.log(`Successfully deleted ${tableName}/${id} from Firestore.`);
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
 */
export async function clearSeededFirestoreDocuments(): Promise<number> {
  let deletedCount = 0;
  for (const tableName of TABLES_TO_SYNC) {
    const colRef = collection(firestoreDb, tableName);
    const snapshot = await getDocs(colRef);
    const seededDocs = snapshot.docs.filter((document) => {
      const data = document.data();
      if (data.is_seed === true || data.is_seed === 1) return true;
      if (typeof data.data === "object" && data.data !== null) {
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
    await Promise.all(seededDocs.map((document) => deleteDoc(document.ref)));
    deletedCount += seededDocs.length;
  }
  return deletedCount;
}

let activeListeners: (() => void)[] = [];
let firestoreQuotaBlocked = false;
let listenersRunning = false;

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
  const pending = db.prepare("SELECT * FROM firestore_sync_outbox ORDER BY id ASC LIMIT 100").all() as any[];
  let flushed = 0;
  for (const item of pending) {
    try {
      const ref = doc(firestoreDb, item.table_name, String(item.record_id));
      if (item.operation === "delete") {
        await deleteDoc(ref);
      } else if (item.operation === "upsert") {
        const payload = JSON.parse(item.payload || "null");
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw new Error("Queued Firestore upsert payload must be a JSON object.");
        }
        await setDoc(ref, payload);
      } else {
        throw new Error(`Unsupported queued Firestore operation "${item.operation}".`);
      }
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

export async function retryFirestoreSync(): Promise<void> {
  const wasQuotaBlocked = firestoreQuotaBlocked;
  firestoreQuotaBlocked = false;
  await flushFirestoreSyncOutbox();
  if (!firestoreQuotaBlocked && (!listenersRunning || wasQuotaBlocked)) {
    startRealTimeSync(wasQuotaBlocked);
  }
}

/**
 * Starts persistent, server-side onSnapshot real-time sync with Firestore.
 */
export function startRealTimeSync(forceRestart = false) {
  if (firestoreQuotaBlocked) {
    console.warn("[RealTimeSync] Firestore quota is exhausted. Cloud listeners remain disabled; local SQLite and Socket.IO stay active.");
    return;
  }
  if (listenersRunning && !forceRestart) return;
  
  console.log("=== STARTING SERVER-SIDE REAL-TIME SYNC WITH FIRESTORE ===");
  
  // Unsubscribe from any active listeners first
  for (const unsub of activeListeners) {
    try {
      unsub();
    } catch (e) {}
  }
  activeListeners = [];
  listenersRunning = false;

  const tablesToListen = [
    "cases",
    "erp_records",
    "clients",
    "users",
    "tasks",
    "invoices",
    "payments",
    "payment_schedules",
    "payment_transactions",
    "court_schedule",
    "voip_calls"
  ];

  for (const tableName of tablesToListen) {
    try {
      const targetDb = getDbForTable(tableName);
      const colRef = collection(firestoreDb, tableName);
      
      const unsubscribe = onSnapshot(colRef, (snapshot) => {
        // Prevent processing if this was triggered during initial boot sync to avoid race conditions
        if ((db as any).isSyncingFromFirestore) return;

        (db as any).isSyncingFromFirestore = true;
        try {
          snapshot.docChanges().forEach((change) => {
            const docId = change.doc.id;
            const data = { ...change.doc.data() };

            if (change.type === "added" || change.type === "modified") {
              // Write to local SQLite
              const info = targetDb.prepare(`PRAGMA table_info("${tableName}")`).all() as Array<{ name: string }>;
              const validColumns = info.map((column) => column.name);
              if (validColumns.length === 0) {
                console.error(`[RealTimeSync] SQLite table "${tableName}" does not exist; ignored Firestore update ${docId}.`);
                return;
              }
              if (validColumns.includes("id") && (data.id === undefined || data.id === null)) {
                data.id = docId;
              }

              const keys = Object.keys(data).filter((key) => key !== "rowid" && validColumns.includes(key));
              if (keys.length > 0) {
                const columns = keys.join(", ");
                const placeholders = keys.map(() => "?").join(", ");
                const values = keys.map((key) => {
                  const val = data[key];
                  if (val === null || val === undefined) return null;
                  if (typeof val === "boolean") return val ? 1 : 0;
                  if (typeof val === "object") return JSON.stringify(val);
                  return val;
                });

                const queryStr = `INSERT OR REPLACE INTO ${tableName} (${columns}) VALUES (${placeholders})`;
                try {
                  targetDb.prepare(queryStr).run(...values);
                  console.log(`[RealTimeSync] Synced addition/modification for ${tableName}/${docId}`);
                } catch (err: any) {
                  console.error(`[RealTimeSync] Error inserting row ${docId} into ${tableName}:`, err.message);
                }
              } else {
                console.error(`[RealTimeSync] Firestore document ${docId} has no fields compatible with SQLite table "${tableName}".`);
              }
            } else if (change.type === "removed") {
              // Delete from local SQLite
              try {
                let deleteQuery = `DELETE FROM ${tableName} WHERE id = ?`;
                if (tableName === "role_permissions") deleteQuery = `DELETE FROM ${tableName} WHERE role = ?`;
                targetDb.prepare(deleteQuery).run(docId);
                console.log(`[RealTimeSync] Synced removal of ${tableName}/${docId}`);
              } catch (err: any) {
                console.error(`[RealTimeSync] Error deleting row ${docId} from ${tableName}:`, err.message);
              }
            }

          });
        } finally {
          (db as any).isSyncingFromFirestore = false;
        }
      }, (err) => {
        if (isQuotaError(err)) {
          firestoreQuotaBlocked = true;
          console.warn(`[RealTimeSync] Firestore quota exceeded for real-time listener on "${tableName}". Real-time updates paused.`);
        } else {
          console.error(`[RealTimeSync] Error in real-time listener for "${tableName}":`, err.message);
        }
        listenersRunning = false;
      });

      activeListeners.push(unsubscribe);
      listenersRunning = true;
    } catch (err: any) {
      listenersRunning = false;
      console.error(`[RealTimeSync] Failed to initialize real-time sync for "${tableName}":`, err.message);
    }
  }

}

export function stopRealTimeSync(): void {
  for (const unsubscribe of activeListeners) {
    try {
      unsubscribe();
    } catch (error) {
      console.error("[RealTimeSync] Failed to stop a Firestore listener:", error);
    }
  }
  activeListeners = [];
  listenersRunning = false;
}
