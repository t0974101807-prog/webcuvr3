import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureLocalTlsCertificates } from "./local-tls.ts";

const dataDirectory = mkdtempSync(path.join(os.tmpdir(), "lawfirm-runtime-validation-"));
process.once("exit", () => {
  rmSync(dataDirectory, { recursive: true, force: true });
});

const configuredPort = Number(process.env.RUNTIME_VALIDATION_PORT || 3000);
if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65533) {
  throw new Error("RUNTIME_VALIDATION_PORT must be an integer between 1 and 65533.");
}
const tls = ensureLocalTlsCertificates(dataDirectory);
console.log(`RUNTIME_VALIDATION_CA_CERT_PATH=${tls.caCertificatePath}`);
const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || randomBytes(32).toString("hex");
const adminPasswordPath = path.join(dataDirectory, "runtime-validation-admin-password");
writeFileSync(adminPasswordPath, `${adminPassword}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
chmodSync(adminPasswordPath, 0o600);

Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: String(configuredPort),
  DEV_PORTS: `${configuredPort},${configuredPort + 1},${configuredPort + 2}`,
  LOCAL_CANONICAL_ORIGIN: `https://localhost:${configuredPort}`,
  SQLITE_DATA_DIR: dataDirectory,
  SQLITE_DB_PATH: path.join(dataDirectory, "lawfirm.db"),
  MEMORY_LOG_DIR: path.join(dataDirectory, "logs", "runtime"),
  SESSION_SECRET: randomBytes(32).toString("hex"),
  ADMIN_INITIAL_PASSWORD: adminPassword,
  HTTPS_KEY_PATH: tls.keyPath,
  HTTPS_CERT_PATH: tls.certificatePath,
  FIRESTORE_OUTBOUND_SYNC: "false",
  FIRESTORE_STARTUP_SYNC_DIRECTION: "disabled",
  FIRESTORE_REALTIME_SYNC: "false",
  FIRESTORE_ALLOW_REMOTE_RESET: "false",
  GOOGLE_APPLICATION_CREDENTIALS: path.join(dataDirectory, "no-cloud-credentials.json"),
  MQTT_URL: "",
  AI_ENABLED: "false",
});

await import("../server.ts");
if (process.env.RUNTIME_VALIDATION_FIXTURES === "1") {
  await import("./seed-runtime-validation-fixtures.mjs");
}
