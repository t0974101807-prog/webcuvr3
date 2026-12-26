import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import { test } from "node:test";
import path from "node:path";
import { configureAppMode } from "./appMode";

test("simulation mode requires a dedicated data directory and cannot run in production", () => {
  assert.throws(
    () => configureAppMode({ NODE_ENV: "development", APP_MODE: "simulation" } as NodeJS.ProcessEnv, "/workspace"),
    /requires SIMULATION_DATA_DIR/,
  );
  assert.throws(
    () => configureAppMode({ NODE_ENV: "production", APP_MODE: "simulation" } as NodeJS.ProcessEnv, "/workspace"),
    /must match NODE_ENV/,
  );
});

test("simulation mode isolates all local storage and disables external connectors", () => {
  const environment = {
    NODE_ENV: "development",
    APP_MODE: "simulation",
    SIMULATION_DATA_DIR: ".legalos-simulation",
    TELEPHONY_GATEWAY_URL: "https://example.invalid/call",
    MQTT_URL: "mqtts://example.invalid",
    LIVEKIT_URL: "https://example.invalid",
  } as NodeJS.ProcessEnv;

  assert.equal(configureAppMode(environment, "/workspace"), "simulation");
  const root = path.resolve("/workspace/.legalos-simulation");
  assert.equal(environment.SQLITE_DATA_DIR, root);
  assert.equal(environment.SQLITE_DB_PATH, path.join(root, "lawfirm.db"));
  assert.equal(environment.UPLOAD_DIR, path.join(root, "uploads"));
  assert.equal(environment.NAS_STORAGE_DIR, path.join(root, "nas_storage"));
  assert.equal(environment.MEMORY_LOG_DIR, path.join(root, "logs", "runtime"));
  assert.equal(environment.TELEPHONY_GATEWAY_URL, "");
  assert.equal(environment.MQTT_URL, "");
  assert.equal(environment.LIVEKIT_URL, "");
  assert.equal(environment.AI_ENABLED, "false");
  assert.equal(environment.FIRESTORE_STARTUP_SYNC_DIRECTION, "disabled");
  assert.equal(environment.TELEPHONY_SIMULATION, "true");
  assert.equal(environment.PAYMENT_SIMULATION, "true");
  assert.equal(environment.SMTP_HOST, "");
  assert.equal(environment.HERMES_API_URL, "");
  assert.equal(environment.AGENT_RUNTIME_API_URL, "");
  assert.equal(environment.LIVEKIT_URL, "");
  assert.equal(environment.OPENMAUSBOT_MCP_COMMAND, "");
  assert.equal(environment.CLOUDFLARE_R2_ACCESS_KEY_ID, "");
});

test("simulation mode rejects storage overrides outside its isolated directory", () => {
  assert.throws(
    () => configureAppMode({
      NODE_ENV: "development",
      APP_MODE: "simulation",
      SIMULATION_DATA_DIR: ".legalos-simulation",
      SQLITE_DB_PATH: "lawfirm.db",
    } as NodeJS.ProcessEnv, "/workspace"),
    /SQLITE_DB_PATH must remain inside SIMULATION_DATA_DIR/,
  );
});

test("simulation mode rejects storage paths that escape through a symlink", () => {
  const testRoot = mkdtempSync(path.join(os.tmpdir(), "legalos-simulation-path-test-"));
  const simulationRoot = path.join(testRoot, "legalos-simulation");
  const outsideStorage = path.join(testRoot, "outside-storage");
  mkdirSync(simulationRoot);
  mkdirSync(outsideStorage);
  symlinkSync(outsideStorage, path.join(simulationRoot, "uploads"), "dir");

  try {
    assert.throws(
      () => configureAppMode({
        NODE_ENV: "development",
        APP_MODE: "simulation",
        SIMULATION_DATA_DIR: simulationRoot,
        UPLOAD_DIR: path.join(simulationRoot, "uploads"),
      } as NodeJS.ProcessEnv, testRoot),
      /UPLOAD_DIR must remain inside SIMULATION_DATA_DIR/,
    );
  } finally {
    rmSync(testRoot, { recursive: true, force: true });
  }
});