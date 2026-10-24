import { config } from "../../config/env";
import db from "../../db/database";

export type AiRuntimeState = "READY" | "NOT_CONFIGURED" | "DISABLED" | "DEGRADED";

export type AiRuntimeStatusResponse = {
  state: AiRuntimeState;
  enabled: boolean;
  consecutiveFailures: number;
  retryAt?: string;
  tokenConfigured: boolean;
  configuredProviderCount: number;
  quotaState: "available" | "exhausted" | "unknown";
  lastRunAt?: string | null;
  lastRunStatus?: "success" | "error" | "idle";
  lastError?: string | null;
};

let consecutiveFailures = 0;
let circuitOpenedUntil = 0;

const CIRCUIT_FAILURE_LIMIT = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;

export function getAiRuntimeStatus(): AiRuntimeStatusResponse {
  const enabled = config.AI_ENABLED;
  const configuredProviderCount = getConfiguredDatabaseProviderCount();
  const tokenConfigured = Boolean(config.GEMINI_API_KEY) || configuredProviderCount > 0;
  const latestAiLog = getLatestAiLog();

  if (!enabled) {
    return {
      state: "DISABLED",
      enabled,
      consecutiveFailures,
      tokenConfigured,
      configuredProviderCount,
      quotaState: "unknown",
      lastRunAt: latestAiLog?.created_at || null,
      lastRunStatus: latestAiLog ? (latestAiLog.status === "success" ? "success" : "error") : "idle",
      lastError: latestAiLog?.error_message || null,
    };
  }

  if (circuitOpenedUntil > Date.now()) {
    return {
      state: "DEGRADED",
      enabled,
      consecutiveFailures,
      retryAt: new Date(circuitOpenedUntil).toISOString(),
      tokenConfigured,
      configuredProviderCount,
      quotaState: "exhausted",
      lastRunAt: latestAiLog?.created_at || null,
      lastRunStatus: latestAiLog ? (latestAiLog.status === "success" ? "success" : "error") : "idle",
      lastError: latestAiLog?.error_message || null,
    };
  }

  const configured = tokenConfigured;
  return {
    state: configured ? "READY" : "NOT_CONFIGURED",
    enabled,
    consecutiveFailures,
    tokenConfigured,
    configuredProviderCount,
    quotaState: consecutiveFailures >= CIRCUIT_FAILURE_LIMIT ? "exhausted" : tokenConfigured ? "available" : "unknown",
    lastRunAt: latestAiLog?.created_at || null,
    lastRunStatus: latestAiLog ? (latestAiLog.status === "success" ? "success" : "error") : "idle",
    lastError: latestAiLog?.error_message || null,
  };
}

export function assertAiAvailable() {
  const status = getAiRuntimeStatus();
  if (status.state === "DISABLED") {
    const error = new Error("AI runtime is disabled. Core Legal OS functions remain available.");
    (error as any).code = "AI_DISABLED";
    throw error;
  }
  if (status.state === "DEGRADED") {
    const error = new Error("AI runtime is temporarily unavailable. Core Legal OS functions remain available.");
    (error as any).code = "AI_DEGRADED";
    throw error;
  }
}

export function recordAiSuccess() {
  consecutiveFailures = 0;
  circuitOpenedUntil = 0;
}

export function recordAiFailure() {
  consecutiveFailures += 1;
  if (consecutiveFailures >= CIRCUIT_FAILURE_LIMIT) {
    circuitOpenedUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
}

function hasConfiguredDatabaseProvider() {
  return getConfiguredDatabaseProviderCount() > 0;
}

function getConfiguredDatabaseProviderCount() {
  try {
    const providers = db.prepare("SELECT COUNT(*) as count FROM ai_providers WHERE is_active = 1 AND TRIM(COALESCE(api_key, '')) != ''").get() as { count: number } | undefined;
    const globalKey = db.prepare("SELECT 1 FROM settings WHERE key = 'ai_api_key' AND TRIM(value) <> '' LIMIT 1").get();
    const environmentKey = Boolean(config.GEMINI_API_KEY && !["MY_GEMINI_API_KEY", "dummy", "your_api_key_here"].includes(config.GEMINI_API_KEY));
    return Number(providers?.count || 0) + (globalKey || environmentKey ? 1 : 0);
  } catch {
    return 0;
  }
}

function getLatestAiLog() {
  try {
    return db.prepare("SELECT created_at, status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1").get() as {
      created_at?: string;
      status?: string;
      error_message?: string;
    } | null;
  } catch {
    return null;
  }
}
