import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-iot-mcp-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.MQTT_URL = "";

const [{ default: db }, { executeMcpTool, mcpToolsRegistry }, { mqttTransport }] = await Promise.all([
  import("../../db/database"),
  import("./mcp.server"),
  import("./mqttTransport"),
]);

const deviceId = "MCP-MQTT-TEST";
db.exec(`
  CREATE TABLE IF NOT EXISTS iot_alerts (
    id TEXT PRIMARY KEY,
    time TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    severity TEXT NOT NULL,
    status TEXT NOT NULL,
    details TEXT NOT NULL
  )
`);
db.prepare(`
  INSERT INTO iot_devices (id, name, device_type, firmware)
  VALUES (?, ?, ?, ?)
`).run(deviceId, "MCP MQTT Test Device", "esp32", "1.0.0");
db.prepare(`
  INSERT INTO device_gpio (device_id, pin, type, name, writable, current_value)
  VALUES (?, 4, 'relay', 'Test Relay', 1, 'OFF')
`).run(deviceId);
db.prepare(`
  INSERT INTO device_firmware (version, model, description, url)
  VALUES ('2.0.0', 'ESP32', 'Test firmware', 'https://firmware.example.test/2.0.0.bin')
`).run();

test("reports the MQTT transport's real unconfigured state through MCP", async () => {
  const result = await executeMcpTool("get_mqtt_status", {}, {
    email: "iot-admin@example.test",
    role: "admin",
  });

  assert.equal(result.success, false);
  assert.equal(result.configured, mqttTransport.getStatus().configured);
  assert.equal(result.status, mqttTransport.getStatus().state);
});

test("does not persist a relay state when MQTT command delivery is unavailable", async () => {
  const result = await executeMcpTool("set_relay", {
    device_id: deviceId,
    pin: 4,
    state: "ON",
  }, {
    email: "iot-admin@example.test",
    role: "admin",
  });
  const pin = db.prepare("SELECT current_value FROM device_gpio WHERE device_id = ? AND pin = 4")
    .get(deviceId) as { current_value: string };

  assert.equal(result.success, false);
  assert.equal(result.status, "COMMAND_TRANSPORT_NOT_CONFIGURED");
  assert.equal(pin.current_value, "OFF");
});

test("rejects relay GPIO pins outside the MQTT device contract", async () => {
  const result = await executeMcpTool("set_relay", {
    device_id: deviceId,
    pin: 1000,
    state: "ON",
  }, {
    email: "iot-admin@example.test",
    role: "admin",
  });

  assert.equal(result.success, false);
  assert.equal(result.status, "INVALID_RELAY_COMMAND");
});

test("returns configured GPIO mappings in the response shape consumed by the gateway UI", async () => {
  const result = await executeMcpTool("get_gpio_config", { device_id: deviceId }, {
    email: "iot-admin@example.test",
    role: "admin",
  });

  assert.equal(result.success, true);
  assert.equal(result.count, 1);
  assert.deepEqual(result.gpio_list[0], {
    pin: 4,
    type: "relay",
    name: "Test Relay",
    mode: "OUTPUT",
    readable: true,
    writable: true,
    unit: undefined,
    current_value: "OFF",
  });
});

test("saves supported GPIO mapping locally without claiming firmware was updated", async () => {
  const result = await executeMcpTool("configure_gpio", {
    device_id: deviceId,
    pin: 25,
    type: "relay",
    name: "Conference Room Light",
    mode: "OUTPUT",
  }, {
    email: "iot-admin@example.test",
    role: "admin",
  });

  assert.equal(result.success, true);
  assert.equal(result.saved_locally, true);
  assert.equal(result.device_updated, false);
  assert.match(result.message, /Firmware chưa được cấu hình/);
});

test("does not report firmware updates or rollbacks without device acknowledgement", async () => {
  const updateResult = await mcpToolsRegistry.update_firmware.handler({
    device_id: deviceId,
    target_version: "2.0.0",
    confirmed: true,
  }, { userEmail: "iot-admin@example.test", userRole: "admin" });
  const firmwareAfterUpdate = db.prepare("SELECT firmware FROM iot_devices WHERE id = ?")
    .get(deviceId) as { firmware: string };

  const rollbackResult = await mcpToolsRegistry.rollback_firmware.handler({
    device_id: deviceId,
    confirmed: true,
  }, { userEmail: "iot-admin@example.test", userRole: "admin" });
  const firmwareAfterRollback = db.prepare("SELECT firmware FROM iot_devices WHERE id = ?")
    .get(deviceId) as { firmware: string };

  assert.equal(updateResult.success, false);
  assert.equal(rollbackResult.success, false);
  assert.equal(firmwareAfterUpdate.firmware, "1.0.0");
  assert.equal(firmwareAfterRollback.firmware, "1.0.0");
});
