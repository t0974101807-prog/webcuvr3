import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

export type AppMode = "development" | "test" | "simulation" | "production";

const SIMULATION_STORAGE_PATHS = [
  "SQLITE_DATA_DIR",
  "SQLITE_DB_PATH",
  "UPLOAD_DIR",
  "NAS_STORAGE_DIR",
  "MEMORY_LOG_DIR",
] as const;

function isWithin(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function resolveExistingPath(candidate: string): string {
  let existingPath = path.resolve(candidate);
  const missingSegments: string[] = [];
  while (!existsSync(existingPath)) {
    const parentPath = path.dirname(existingPath);
    if (parentPath === existingPath) return path.resolve(candidate);
    missingSegments.unshift(path.basename(existingPath));
    existingPath = parentPath;
  }
  return path.resolve(realpathSync(existingPath), ...missingSegments);
}

export function configureAppMode(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): AppMode {
  const nodeEnvironment = environment.NODE_ENV?.trim().toLowerCase() || "development";
  const requestedMode = environment.APP_MODE?.trim().toLowerCase();
  const mode = requestedMode || (nodeEnvironment === "production" ? "production" : nodeEnvironment === "test" ? "test" : "development");
  if (!["development", "test", "simulation", "production"].includes(mode)) {
    throw new Error(`APP_MODE must be development, test, simulation, or production; received "${mode}".`);
  }
  if ((nodeEnvironment === "production") !== (mode === "production")) {
    throw new Error("APP_MODE=production must match NODE_ENV=production, and simulation cannot run in production.");
  }

  environment.APP_MODE = mode;
  if (mode !== "simulation") return mode as AppMode;

  const simulationDirectory = environment.SIMULATION_DATA_DIR?.trim();
  if (!simulationDirectory) {
    throw new Error("APP_MODE=simulation requires SIMULATION_DATA_DIR to keep simulated state separate from application data.");
  }

  const absoluteCwd = resolveExistingPath(cwd);
  const dataRoot = resolveExistingPath(path.resolve(absoluteCwd, simulationDirectory));
  if (dataRoot === absoluteCwd || dataRoot === path.dirname(absoluteCwd) || !path.basename(dataRoot).toLowerCase().includes("simulat")) {
    throw new Error("SIMULATION_DATA_DIR must be a dedicated directory whose name includes 'simulat'; project and production data paths are not allowed.");
  }

  const isolatedPaths: Record<(typeof SIMULATION_STORAGE_PATHS)[number], string> = {
    SQLITE_DATA_DIR: dataRoot,
    SQLITE_DB_PATH: path.join(dataRoot, "lawfirm.db"),
    UPLOAD_DIR: path.join(dataRoot, "uploads"),
    NAS_STORAGE_DIR: path.join(dataRoot, "nas_storage"),
    MEMORY_LOG_DIR: path.join(dataRoot, "logs", "runtime"),
  };
  for (const key of SIMULATION_STORAGE_PATHS) {
    const configuredPath = environment[key]?.trim();
    if (configuredPath && !isWithin(dataRoot, resolveExistingPath(path.resolve(absoluteCwd, configuredPath)))) {
      throw new Error(`${key} must remain inside SIMULATION_DATA_DIR while APP_MODE=simulation.`);
    }
    environment[key] = isolatedPaths[key];
  }

  Object.assign(environment, {
    GEMINI_API_KEY: "",
    HERMES_API_URL: "",
    HERMES_API_KEY: "",
    AGENT_RUNTIME_API_URL: "",
    AGENT_RUNTIME_API_KEY: "",
    SMTP_HOST: "",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    SMTP_FROM: "",
    SMTP_PORT: "587",
    SMTP_SECURE: "false",
    AI_ENABLED: "false",
    FIRESTORE_OUTBOUND_SYNC: "false",
    FIRESTORE_STARTUP_SYNC_DIRECTION: "disabled",
    FIRESTORE_REALTIME_SYNC: "false",
    FIRESTORE_ALLOW_REMOTE_RESET: "false",
    MQTT_URL: "",
    LIVEKIT_URL: "",
    LIVEKIT_API_KEY: "",
    LIVEKIT_API_SECRET: "",
    TELEPHONY_GATEWAY_URL: "",
    TELEPHONY_GATEWAY_SECRET: "",
    TELEPHONY_CALLBACK_URL: "",
    TELEPHONY_WEBHOOK_SECRET: "",
    OPENMAUSBOT_MCP_COMMAND: "",
    OPENMAUSBOT_MCP_ARGS: "[]",
    OPENMAUSBOT_URL: "",
    OPENMAUSBOT_TOKEN: "",
    TELEPHONY_SIMULATION: "true",
    PAYMENT_SIMULATION: "true",
    CLOUDFLARE_R2_ENABLED: "false",
    CLOUDFLARE_R2_ACCOUNT_ID: "",
    CLOUDFLARE_R2_ACCESS_KEY_ID: "",
    CLOUDFLARE_R2_SECRET_ACCESS_KEY: "",
    CLOUDFLARE_R2_BUCKET: "",
  });

  return "simulation";
}