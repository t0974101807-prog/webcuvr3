import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const projectRoot = process.cwd();
const dataDirectory = path.join(projectRoot, ".local-data");
const localConfigPath = path.join(dataDirectory, "local.env");
const databasePath = path.join(dataDirectory, "lawfirm.db");

mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
chmodSync(dataDirectory, 0o700);

let isFirstRun = false;
if (!existsSync(localConfigPath)) {
  if (existsSync(databasePath)) {
    throw new Error(
      `Local database exists at ${databasePath}, but its credential file is missing. Restore .local-data/local.env; do not generate a new password for an existing database.`
    );
  }
  const localConfig = {
    ADMIN_INITIAL_PASSWORD: randomBytes(32).toString("hex"),
    SESSION_SECRET: randomBytes(32).toString("hex"),
  };
  const contents = Object.entries(localConfig)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n") + "\n";
  writeFileSync(localConfigPath, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
  isFirstRun = true;
}

chmodSync(localConfigPath, 0o600);
const localConfig = dotenv.parse(readFileSync(localConfigPath));
if (!/^[a-f0-9]{64}$/i.test(localConfig.ADMIN_INITIAL_PASSWORD || "")
  || !/^[a-f0-9]{64}$/i.test(localConfig.SESSION_SECRET || "")) {
  throw new Error(
    `Local configuration at ${localConfigPath} is invalid. Preserve the file and restore its 64-character hexadecimal ADMIN_INITIAL_PASSWORD and SESSION_SECRET values.`
  );
}

Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "3000",
  LOCAL_CANONICAL_ORIGIN: "http://localhost:3000",
  SQLITE_DATA_DIR: dataDirectory,
  SQLITE_DB_PATH: databasePath,
  AI_ENABLED: "false",
  FIRESTORE_OUTBOUND_SYNC: "false",
  FIRESTORE_STARTUP_SYNC_DIRECTION: "disabled",
  FIRESTORE_REALTIME_SYNC: "false",
  FIRESTORE_ALLOW_REMOTE_RESET: "false",
  MQTT_URL: "",
  ADMIN_INITIAL_PASSWORD: localConfig.ADMIN_INITIAL_PASSWORD,
  SESSION_SECRET: localConfig.SESSION_SECRET,
});

console.info("Local app URL: http://localhost:3000");
console.info(`Local SQLite data: ${databasePath}`);
if (isFirstRun) {
  console.info("First-run admin credentials (save them securely; shown only once):");
  console.info("Username: admin");
  console.info(`Password: ${localConfig.ADMIN_INITIAL_PASSWORD}`);
}

await import("../server.ts");
