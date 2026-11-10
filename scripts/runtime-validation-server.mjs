import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDirectory = mkdtempSync(path.join(os.tmpdir(), "lawfirm-runtime-validation-"));

Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "4319",
  DEV_PORTS: "4319,4320",
  LOCAL_CANONICAL_ORIGIN: "http://localhost:4319",
  SQLITE_DATA_DIR: dataDirectory,
  SQLITE_DB_PATH: path.join(dataDirectory, "lawfirm.db"),
  SESSION_SECRET: "runtime-validation-only-session-secret",
  FIRESTORE_OUTBOUND_SYNC: "false",
  FIRESTORE_STARTUP_SYNC_DIRECTION: "disabled",
  FIRESTORE_REALTIME_SYNC: "false",
  FIRESTORE_ALLOW_REMOTE_RESET: "false",
  GOOGLE_APPLICATION_CREDENTIALS: path.join(dataDirectory, "no-cloud-credentials.json"),
  MQTT_URL: "",
  AI_ENABLED: "false",
});

process.once("exit", () => {
  rmSync(dataDirectory, { recursive: true, force: true });
});

await import("../server.ts");
