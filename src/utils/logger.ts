import db from "../db/database";
import { v4 as uuidv4 } from "uuid";

export function isVerboseLoggingEnabled() {
  const enabled = process.env.ENABLE_VERBOSE_LOGS ?? process.env.ENABLE_DEBUG_LOGS ?? (process.env.NODE_ENV !== "production");
  if (typeof enabled === "string") {
    return ["1", "true", "yes", "on"].includes(enabled.toLowerCase());
  }
  return Boolean(enabled);
}

export function debugLog(...args: unknown[]) {
  if (isVerboseLoggingEnabled()) {
    console.log(...args);
  }
}

export function infoLog(...args: unknown[]) {
  if (process.env.NODE_ENV !== "production" || process.env.ENABLE_INFO_LOGS === "true") {
    console.info(...args);
  }
}

export function logAction(user: string, action: string) {
  try {
    db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
      uuidv4(), user, action, new Date().toISOString()
    );
  } catch (err) {
    console.error("Failed to log action:", err);
  }
}
