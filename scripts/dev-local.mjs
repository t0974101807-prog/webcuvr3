import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { ensureLocalTlsCertificates } from "./local-tls.ts";

dotenv.config({ quiet: true });

const projectRoot = process.cwd();
const isolatedDataDirectory = path.join(projectRoot, ".local-data");
const localConfigPath = path.join(isolatedDataDirectory, "local.env");
const sessionSecretPath = path.join(isolatedDataDirectory, "session.secret");
const projectDatabasePath = path.join(projectRoot, "lawfirm.db");
const configuredPort = process.env.PORT?.trim() || "3000";
if (!/^\d+$/.test(configuredPort) || Number(configuredPort) < 1 || Number(configuredPort) > 65535) {
  throw new Error(`PORT must be an integer between 1 and 65535; received "${configuredPort}".`);
}
const useProjectDatabase = !existsSync(localConfigPath) && existsSync(projectDatabasePath);
const dataDirectory = useProjectDatabase ? projectRoot : isolatedDataDirectory;
const databasePath = useProjectDatabase
  ? projectDatabasePath
  : path.join(isolatedDataDirectory, "lawfirm.db");

let localConfig;
if (!useProjectDatabase) {
  mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
  chmodSync(dataDirectory, 0o700);

  let isFirstRun = false;
  if (!existsSync(localConfigPath)) {
    if (existsSync(databasePath)) {
      throw new Error(
        `Local database exists at ${databasePath}, but its credential file is missing. Restore .local-data/local.env; do not generate a new password for an existing database.`
      );
    }
    const newLocalConfig = {
      ADMIN_INITIAL_PASSWORD: randomBytes(32).toString("hex"),
      SESSION_SECRET: randomBytes(32).toString("hex"),
    };
    const contents = Object.entries(newLocalConfig)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n";
    writeFileSync(localConfigPath, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
    isFirstRun = true;
  }

  chmodSync(localConfigPath, 0o600);
  localConfig = dotenv.parse(readFileSync(localConfigPath));
  if (!/^[a-f0-9]{64}$/i.test(localConfig.ADMIN_INITIAL_PASSWORD || "")
    || !/^[a-f0-9]{64}$/i.test(localConfig.SESSION_SECRET || "")) {
    throw new Error(
      `Local configuration at ${localConfigPath} is invalid. Preserve the file and restore its 64-character hexadecimal ADMIN_INITIAL_PASSWORD and SESSION_SECRET values.`
    );
  }
  if (isFirstRun) {
    console.info("First-run admin credentials (save them securely; shown only once):");
    console.info("Username: admin");
    console.info(`Password: ${localConfig.ADMIN_INITIAL_PASSWORD}`);
  }
}

function getDevelopmentSessionSecret() {
  const configuredSecret = process.env.SESSION_SECRET?.trim() || localConfig?.SESSION_SECRET;
  if (configuredSecret) return configuredSecret;

  mkdirSync(isolatedDataDirectory, { recursive: true, mode: 0o700 });
  chmodSync(isolatedDataDirectory, 0o700);
  if (!existsSync(sessionSecretPath)) {
    try {
      writeFileSync(sessionSecretPath, `${randomBytes(32).toString("hex")}\n`, {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600,
      });
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }
  }

  chmodSync(sessionSecretPath, 0o600);
  const storedSecret = readFileSync(sessionSecretPath, "utf8").trim();
  if (!/^[a-f0-9]{64}$/i.test(storedSecret)) {
    throw new Error(
      `Local session secret at ${sessionSecretPath} is invalid. Preserve the file and restore its 64-character hexadecimal value.`
    );
  }
  return storedSecret;
}

const sessionSecret = getDevelopmentSessionSecret();
const localTls = ensureLocalTlsCertificates(projectRoot);
const configuredDevelopmentPorts = process.env.DEV_PORTS?.trim()
  || `${configuredPort},3000,3001,5173`;

Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: configuredPort,
  DEV_PORTS: configuredDevelopmentPorts,
  LOCAL_CANONICAL_ORIGIN: `https://localhost:${configuredPort}`,
  HTTPS_KEY_PATH: localTls.keyPath,
  HTTPS_CERT_PATH: localTls.certificatePath,
  SQLITE_DATA_DIR: dataDirectory,
  SQLITE_DB_PATH: databasePath,
  AI_ENABLED: "true",
  FIRESTORE_OUTBOUND_SYNC: "false",
  FIRESTORE_STARTUP_SYNC_DIRECTION: "disabled",
  FIRESTORE_REALTIME_SYNC: "false",
  FIRESTORE_ALLOW_REMOTE_RESET: "false",
  MQTT_URL: "",
  ...(localConfig ? { ADMIN_INITIAL_PASSWORD: localConfig.ADMIN_INITIAL_PASSWORD } : {}),
  SESSION_SECRET: sessionSecret,
});

console.info(`Local app URL: https://localhost:${configuredPort}`);
if (localTls.created) {
  console.info(`Trust the local HTTPS CA once: ${localTls.caCertificatePath}`);
}
console.info(`Local SQLite data: ${databasePath}`);
if (useProjectDatabase) console.info("Using the existing project database and accounts.");

await import("../server.ts");
