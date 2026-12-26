import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";
import { ensureLocalTlsCertificates } from "./local-tls.ts";

dotenv.config({ quiet: true });

const projectRoot = process.cwd();
const isolatedDataDirectory = path.join(projectRoot, ".local-data");
const simulationMode = process.env.APP_MODE?.trim() === "simulation";
const configuredSimulationDirectory = process.env.SIMULATION_DATA_DIR?.trim();
if (simulationMode && !configuredSimulationDirectory) {
  throw new Error("APP_MODE=simulation requires SIMULATION_DATA_DIR; the project database will not be used.");
}
const simulationDataDirectory = simulationMode
  ? path.resolve(projectRoot, configuredSimulationDirectory)
  : null;
if (simulationDataDirectory && (
  simulationDataDirectory === projectRoot
  || simulationDataDirectory === path.dirname(projectRoot)
  || !path.basename(simulationDataDirectory).toLowerCase().includes("simulat")
)) {
  throw new Error("SIMULATION_DATA_DIR must be a dedicated directory whose name includes 'simulat'.");
}
const profileDataDirectory = simulationDataDirectory || isolatedDataDirectory;
const localConfigPath = path.join(profileDataDirectory, "local.env");
const sessionSecretPath = path.join(profileDataDirectory, "session.secret");
const projectDatabasePath = path.join(projectRoot, "lawfirm.db");
const configuredPort = process.env.PORT?.trim() || "3000";
if (!/^\d+$/.test(configuredPort) || Number(configuredPort) < 1 || Number(configuredPort) > 65535) {
  throw new Error(`PORT must be an integer between 1 and 65535; received "${configuredPort}".`);
}
const useProjectDatabase = !simulationMode && !existsSync(localConfigPath) && existsSync(projectDatabasePath);
const dataDirectory = simulationMode ? profileDataDirectory : useProjectDatabase ? projectRoot : isolatedDataDirectory;
const databasePath = simulationMode
  ? path.join(dataDirectory, "lawfirm.db")
  : useProjectDatabase
  ? projectDatabasePath
  : path.join(isolatedDataDirectory, "lawfirm.db");
const desktopSharedDataDirectory = simulationMode
  ? path.join(dataDirectory, "desktop-support")
  : path.join(os.homedir(), "Library", "Application Support", "vn.anhduonglaw.desktop");
const desktopSharedConfigPath = path.join(desktopSharedDataDirectory, "shared-local-data.json");
const desktopAiSecretsKeyPath = path.join(desktopSharedDataDirectory, "ai-secrets.key");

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
const localTls = ensureLocalTlsCertificates(simulationMode ? dataDirectory : projectRoot);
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
  ...(simulationMode ? {
    APP_MODE: "simulation",
    SIMULATION_DATA_DIR: dataDirectory,
    UPLOAD_DIR: path.join(dataDirectory, "uploads"),
    NAS_STORAGE_DIR: path.join(dataDirectory, "nas_storage"),
    MEMORY_LOG_DIR: path.join(dataDirectory, "logs", "runtime"),
  } : {}),
});

mkdirSync(desktopSharedDataDirectory, { recursive: true, mode: 0o700 });
chmodSync(desktopSharedDataDirectory, 0o700);
function loadOrCreateDesktopAiSecretsKey() {
  const configuredKey = process.env.AI_SECRETS_ENCRYPTION_KEY?.trim();
  if (configuredKey) {
    const key = /^[a-f\d]{64}$/i.test(configuredKey)
      ? configuredKey.toLowerCase()
      : Buffer.from(configuredKey, "base64").toString("hex");
    if (!/^[a-f\d]{64}$/i.test(key)) {
      throw new Error("AI_SECRETS_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or base64.");
    }
    return key;
  }

  try {
    const existingKey = readFileSync(desktopAiSecretsKeyPath, "utf8").trim();
    if (!/^[a-f\d]{64}$/i.test(existingKey)) {
      throw new Error(`The desktop AI encryption key at ${desktopAiSecretsKeyPath} is invalid.`);
    }
    return existingKey;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const generatedKey = randomBytes(32).toString("hex");
  try {
    writeFileSync(desktopAiSecretsKeyPath, `${generatedKey}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    chmodSync(desktopAiSecretsKeyPath, 0o600);
    return generatedKey;
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    const existingKey = readFileSync(desktopAiSecretsKeyPath, "utf8").trim();
    if (!/^[a-f\d]{64}$/i.test(existingKey)) {
      throw new Error(`The desktop AI encryption key at ${desktopAiSecretsKeyPath} is invalid.`);
    }
    return existingKey;
  }
}

const encryptionKey = loadOrCreateDesktopAiSecretsKey();
process.env.AI_SECRETS_ENCRYPTION_KEY = encryptionKey;
const temporarySharedConfigPath = `${desktopSharedConfigPath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
const sharedDataConfig = {
  shared: true,
  databasePath,
  dataDirectory,
  uploadDirectory: path.resolve(projectRoot, process.env.UPLOAD_DIR || "uploads"),
  legacyLicenseDatabasePath: path.join(desktopSharedDataDirectory, "data", "lawfirm.db"),
  aiSecretsEncryptionKey: encryptionKey,
};
writeFileSync(temporarySharedConfigPath, `${JSON.stringify(sharedDataConfig)}\n`, {
  encoding: "utf8",
  flag: "wx",
  mode: 0o600,
});
chmodSync(temporarySharedConfigPath, 0o600);
renameSync(temporarySharedConfigPath, desktopSharedConfigPath);
process.env.LEGACY_LICENSE_DB_PATH = sharedDataConfig.legacyLicenseDatabasePath;

console.info(`Local app URL: https://localhost:${configuredPort}`);
if (localTls.created) {
  console.info(`Trust the local HTTPS CA once: ${localTls.caCertificatePath}`);
}
console.info(`Local SQLite data: ${databasePath}`);
if (useProjectDatabase) console.info("Using the existing project database and accounts.");
console.info("The macOS app will use this Local database, uploads directory, and AI encryption key.");

await import("../server.ts");
