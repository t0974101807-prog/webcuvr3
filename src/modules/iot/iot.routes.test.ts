import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";
import { hashDeviceApiKey } from "./deviceApiKey";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-iot-http-test-"));
const originalCwd = process.cwd();
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }, { default: iotRouter }, { cleanupExpiredPersonTracks }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./iot.routes"),
  import("./personTracking.routes"),
  import("../auth/auth.service"),
]);

const deviceId = "DEVICE-HTTP-TEST";
const apiKey = "iot-device-test-key-000000000000000000000000";
const cameraDeviceId = "CAMERA-TRACK-HTTP-TEST";
const cameraApiKey = "iot-camera-test-key-000000000000000000000000";
db.prepare(`
  INSERT INTO iot_devices (id, name, device_type, api_key, status, last_seen)
  VALUES (?, ?, ?, ?, 'offline', NULL)
`).run(deviceId, "HTTP Integration Sensor", "weather_station", hashDeviceApiKey(apiKey));
db.prepare(`
  INSERT INTO iot_devices (id, name, device_type, api_key, status, last_seen)
  VALUES (?, ?, ?, ?, 'offline', NULL)
`).run(cameraDeviceId, "HTTP Integration Camera", "esp32_cam", hashDeviceApiKey(cameraApiKey));
db.prepare(`
  INSERT INTO device_gpio (device_id, pin, type, name, mode, readable, writable, unit, current_value)
  VALUES (?, 25, 'temperature', 'Temperature sensor', 'INPUT', 1, 0, 'C', NULL)
`).run(deviceId);
db.prepare(`
  INSERT INTO device_gpio (device_id, pin, type, name, mode, readable, writable, unit, current_value)
  VALUES (?, 26, 'humidity', 'Humidity sensor', 'INPUT', 1, 0, '%', NULL)
`).run(deviceId);
db.prepare(`
  INSERT INTO device_gpio (device_id, pin, type, name, mode, readable, writable, unit, current_value)
  VALUES (?, 27, 'relay', 'Test relay', 'OUTPUT', 1, 1, NULL, 'OFF')
`).run(deviceId);
db.prepare(`
  INSERT INTO device_gpio (device_id, pin, type, name, mode, readable, writable, unit, current_value)
  VALUES (?, 28, 'light', 'Test light output', 'OUTPUT', 1, 1, NULL, 'OFF')
`).run(deviceId);
const employeeId = db.prepare(`
  INSERT INTO users (username, password, name, role, staff_code)
  VALUES (?, ?, ?, ?, ?)
`).run("iot-http-test-user", "not-used", "IoT HTTP Test User", "staff", "IOTTEST001").lastInsertRowid;
const employeeSessionId = "iot-http-test-employee-session";
assert.equal(AuthService.claimLoginSession(Number(employeeId), employeeSessionId, testNow() + 60 * 60 * 1000), true);
const employeeToken = AuthService.generateJwtToken({
  id: Number(employeeId),
  username: "iot-http-test-user",
  name: "IoT HTTP Test User",
  role: "staff",
  staff_code: "IOTTEST001",
  account_type: "INTERNAL",
}, employeeSessionId);
const clientUserId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, ?)
`).run("iot-http-test-client", "not-used", "IoT Test Client", "client", "CUSTOMER").lastInsertRowid);
const clientSessionId = "iot-http-test-client-session";
assert.equal(AuthService.claimLoginSession(clientUserId, clientSessionId, testNow() + 60 * 60 * 1000), true);
const clientToken = AuthService.generateJwtToken({
  id: clientUserId,
  username: "iot-http-test-client",
  name: "IoT Test Client",
  role: "client",
  account_type: "CUSTOMER",
}, clientSessionId);
const trackingAdminId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)
`).run("iot-tracking-admin", "not-used", "IoT Tracking Admin", "admin").lastInsertRowid);
const trackingAdminSessionId = "iot-tracking-admin-session";
assert.equal(AuthService.claimLoginSession(trackingAdminId, trackingAdminSessionId, testNow() + 24 * 60 * 60 * 1000), true);
const trackingAdminToken = AuthService.generateJwtToken({
  id: trackingAdminId,
  username: "iot-tracking-admin",
  name: "IoT Tracking Admin",
  role: "admin",
}, trackingAdminSessionId);

const app = express();
app.use(express.json());
app.use(iotRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  try {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  } finally {
    db.close();
    process.chdir(originalCwd);
    rmSync(isolatedRoot, { recursive: true, force: true });
  }
});

test("MCP diagnostics and permission mappings are restricted while audit logs allow authenticated accounts", async () => {
  db.prepare("INSERT INTO device_logs (device_id, log_level, message) VALUES (?, ?, ?)")
    .run(deviceId, "INFO", "dummy diagnostic log");

  for (const route of [`/mcp/device-logs/${deviceId}`, "/mcp/permissions"]) {
    const customerResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: "Bearer " + clientToken },
    });
    assert.equal(customerResponse.status, 403, `${route} must deny customer accounts`);

    const operatorResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: "Bearer " + trackingAdminToken },
    });
    assert.equal(operatorResponse.status, 200, `${route} must remain available to authorized operators`);
  }

  const customerAuditResponse = await fetch(`${baseUrl}/mcp/audit-logs`, {
    headers: { authorization: "Bearer " + clientToken },
  });
  assert.equal(customerAuditResponse.status, 200, "authenticated customers must be able to read audit logs");

  const operatorAuditResponse = await fetch(`${baseUrl}/mcp/audit-logs`, {
    headers: { authorization: "Bearer " + trackingAdminToken },
  });
  assert.equal(operatorAuditResponse.status, 200, "authorized operators must retain audit log access");
});

test("IoT monitoring and attendance logs are unavailable to customer accounts", async () => {
  const internalReadRoutes = [
    "/devices",
    "/weather",
    "/attendance-events",
    "/rules",
    "/alerts",
    "/mqtt/status",
    "/mcp/tools",
  ];

  for (const route of internalReadRoutes) {
    const customerResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: `Bearer ${clientToken}` },
    });
    const operatorResponse = await fetch(`${baseUrl}${route}`, {
      headers: { authorization: `Bearer ${trackingAdminToken}` },
    });

    assert.equal(customerResponse.status, 403, `${route} must deny customer accounts`);
    assert.equal(operatorResponse.status, 200, `${route} must remain available to authorized internal operators`);
  }
});

test("accepts an authenticated hardware heartbeat and persists reported status", async () => {
  const response = await fetch(`${baseUrl}/heartbeat`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({
      device_id: deviceId,
      firmware_version: "2.1.0",
      ip_address: "192.168.10.25",
      wifi_status: "connected",
      mqtt_status: "disconnected",
      rssi: -48,
      cpu_usage: 12.5,
      memory_usage: 40,
      uptime: 3600,
    }),
  });
  const result = await response.json() as { success: boolean };
  const device = db.prepare("SELECT status, firmware, ip_address, wifi_status, mqtt_status, rssi FROM iot_devices WHERE id = ?")
    .get(deviceId) as Record<string, unknown>;

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(device.status, "online");
  assert.equal(device.firmware, "2.1.0");
  assert.equal(device.ip_address, "192.168.10.25");
  assert.equal(device.wifi_status, "connected");
  assert.equal(device.mqtt_status, "disconnected");
  assert.equal(device.rssi, -48);
});

test("does not acknowledge a device action when the command transport is not configured", async () => {
  const commandDeviceId = "COMMAND-TRANSPORT-HTTP-TEST";
  db.prepare(`
    INSERT INTO iot_devices (id, name, device_type, api_key, status, last_seen)
    VALUES (?, ?, ?, ?, 'offline', NULL)
  `).run(commandDeviceId, "Command Transport Test Device", "esp32", hashDeviceApiKey("command-transport-test-key"));
  db.prepare(`
    INSERT INTO device_gpio (device_id, pin, type, name, mode, readable, writable, unit, current_value)
    VALUES (?, 27, 'relay', 'Command relay', 'OUTPUT', 1, 1, NULL, 'OFF')
  `).run(commandDeviceId);

  const response = await fetch(`${baseUrl}/devices/${commandDeviceId}/action`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${trackingAdminToken}`,
    },
    body: JSON.stringify({ action: "RELAY_ON_27" }),
  });
  const result = await response.json() as { success: boolean; status: string };
  const device = db.prepare("SELECT status, last_seen FROM iot_devices WHERE id = ?")
    .get(commandDeviceId) as { status: string; last_seen: string | null };

  assert.equal(response.status, 501);
  assert.equal(result.success, false);
  assert.equal(result.status, "COMMAND_TRANSPORT_NOT_CONFIGURED");
  assert.equal(device.status, "offline");
  assert.equal(device.last_seen, null);
});

test("rejects unsupported reboot and OTA commands before contacting MQTT", async () => {
  for (const action of ["REBOOT", "OTA_UPDATE", "OTA UPDATE"]) {
    const response = await fetch(`${baseUrl}/devices/${deviceId}/action`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${trackingAdminToken}`,
      },
      body: JSON.stringify({ action }),
    });
    const result = await response.json() as { success: boolean; status: string };

    assert.equal(response.status, 422);
    assert.equal(result.success, false);
    assert.equal(result.status, "UNSUPPORTED_DEVICE_ACTION");
  }
});

test("rejects commands for GPIO pins that are configured as read-only", async () => {
  const response = await fetch(`${baseUrl}/devices/${deviceId}/action`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${trackingAdminToken}`,
    },
    body: JSON.stringify({ action: "RELAY_ON_25" }),
  });
  const result = await response.json() as { success: boolean; message: string };

  assert.equal(response.status, 422);
  assert.equal(result.success, false);
  assert.match(result.message, /chỉ đọc/);
});

test("does not route writable non-relay GPIO pins through relay commands", async () => {
  const response = await fetch(`${baseUrl}/devices/${deviceId}/action`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${trackingAdminToken}`,
    },
    body: JSON.stringify({ action: "RELAY_ON_28" }),
  });
  const result = await response.json() as { success: boolean; message: string };

  assert.equal(response.status, 422);
  assert.equal(result.success, false);
  assert.match(result.message, /relay/i);
});

test("stores exact sensor and GPIO readings including zero", async () => {
  db.prepare(`
    INSERT INTO iot_rules (id, name, triggerDevice, triggerParam, operator, triggerValue, actionDevice, actionCommand, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run("RULE-HTTP-TEST", "Zero temperature test", deviceId, "temperature", "=", "0", "ACTUATOR-HTTP-TEST", "RELAY_ON");

  const response = await fetch(`${baseUrl}/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({
      device_id: deviceId,
      temperature: 0,
      humidity: 0,
      air_quality: 0,
      pressure: 1012.5,
    }),
  });
  const result = await response.json() as { success: boolean };
  const measurement = db.prepare("SELECT temperature, humidity, air_quality, pressure FROM iot_telemetry WHERE device_id = ? ORDER BY id DESC LIMIT 1")
    .get(deviceId) as Record<string, number>;
  const gpio = db.prepare("SELECT current_value FROM device_gpio WHERE device_id = ? AND pin = 25")
    .get(deviceId) as { current_value: string };
  const topLevelGpio = db.prepare("SELECT current_value FROM device_gpio WHERE device_id = ? AND type = 'humidity'")
    .get(deviceId) as { current_value: string };
  const automationAlert = db.prepare("SELECT status, title FROM iot_alerts WHERE id = 'EXEC-RULE-HTTP-TEST'").get() as { status: string; title: string } | undefined;

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(measurement.temperature, 0);
  assert.equal(measurement.humidity, 0);
  assert.equal(measurement.air_quality, 0);
  assert.equal(measurement.pressure, 1012.5);
  assert.equal(gpio.current_value, "0");
  assert.equal(topLevelGpio.current_value, "0");
  assert.equal(automationAlert?.status, "active");
  assert.match(automationAlert?.title || "", /AUTOMATION PENDING/);
});

test("rejects an invalid device key without storing telemetry", async () => {
  const response = await fetch(`${baseUrl}/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": "wrong-key" },
    body: JSON.stringify({ device_id: deviceId, temperature: 22 }),
  });

  assert.equal(response.status, 401);
  const telemetryCount = db.prepare("SELECT COUNT(*) AS count FROM iot_telemetry WHERE device_id = ?").get(deviceId) as { count: number };
  assert.equal(telemetryCount.count, 1);
});

test("rejects malformed telemetry before database writes", async () => {
  const response = await fetch(`${baseUrl}/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ device_id: deviceId, humidity: 101 }),
  });

  assert.equal(response.status, 400);
  const telemetryCount = db.prepare("SELECT COUNT(*) AS count FROM iot_telemetry WHERE device_id = ?").get(deviceId) as { count: number };
  assert.equal(telemetryCount.count, 1);
});

test("accepts short-lived non-biometric person track events from registered camera devices", async () => {
  const observedAt = new Date().toISOString();
  const response = await fetch(`${baseUrl}/person-tracks`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey },
    body: JSON.stringify({
      device_id: cameraDeviceId,
      track_id: "camera-session-7-track-12",
      event_type: "entered",
      confidence: 0.91,
      center_x: 0.42,
      center_y: 0.75,
      observed_at: observedAt,
    }),
  });
  const result = await response.json() as { success: boolean; event?: { track_id: string; event_type: string } };
  const event = db.prepare(`
    SELECT device_id, track_id, event_type, confidence, center_x, center_y, observed_at, expires_at
    FROM iot_person_track_events WHERE device_id = ? ORDER BY id DESC LIMIT 1
  `).get(cameraDeviceId) as {
    device_id: string;
    track_id: string;
    event_type: string;
    confidence: number;
    center_x: number;
    center_y: number;
    observed_at: string;
    expires_at: string;
  } | undefined;

  assert.equal(response.status, 201);
  assert.equal(result.success, true);
  assert.equal(result.event?.track_id, "camera-session-7-track-12");
  assert.equal(result.event?.event_type, "entered");
  assert.equal(event?.device_id, cameraDeviceId);
  assert.equal(event?.confidence, 0.91);
  assert.equal(event?.center_x, 0.42);
  assert.equal(event?.center_y, 0.75);
  assert.equal(Date.parse(event?.expires_at || "") - Date.parse(event?.observed_at || ""), 24 * 60 * 60 * 1000);
});

test("updates the current track snapshot instead of storing every tracker frame", async () => {
  const response = await fetch(`${baseUrl}/person-tracks`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey },
    body: JSON.stringify({
      device_id: cameraDeviceId,
      track_id: "camera-session-7-track-12",
      event_type: "moved",
      confidence: 0.93,
      center_x: 0.48,
      center_y: 0.72,
      observed_at: new Date(testNow() + 1).toISOString(),
    }),
  });
  const result = await response.json() as { success: boolean; event?: { id: number; event_type: string } };
  const stored = db.prepare(`
    SELECT id, event_type, confidence, center_x FROM iot_person_track_events
    WHERE device_id = ? AND track_id = ?
  `).all(cameraDeviceId, "camera-session-7-track-12") as Array<Record<string, number | string>>;

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.event?.event_type, "moved");
  assert.equal(stored.length, 1);
  assert.equal(result.event?.id, stored[0].id);
  assert.equal(stored[0].confidence, 0.93);
  assert.equal(stored[0].center_x, 0.48);
});

test("requires an authorized IoT role to read person track events", async () => {
  const response = await fetch(`${baseUrl}/person-tracks`);
  assert.equal(response.status, 401);
});

test("returns tracking events to an authenticated administrator", async () => {
  const response = await fetch(`${baseUrl}/person-tracks`, {
    headers: { authorization: `Bearer ${trackingAdminToken}` },
  });
  const result = await response.json() as { success: boolean; events: Array<{ track_id: string }> };

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.events[0]?.track_id, "camera-session-7-track-12");
});

test("physically deletes person track events after their retention deadline", () => {
  const expiredAt = new Date(testNow() - 60_000).toISOString();
  db.prepare(`
    INSERT INTO iot_person_track_events (device_id, track_id, event_type, observed_at, expires_at)
    VALUES (?, ?, 'exited', ?, ?)
  `).run(cameraDeviceId, "expired-track", expiredAt, expiredAt);

  assert.equal(cleanupExpiredPersonTracks(), 1);
  const remaining = db.prepare("SELECT COUNT(*) AS count FROM iot_person_track_events").get() as { count: number };
  assert.equal(remaining.count, 1);
});

test("rejects person tracking payloads containing identity or image fields", async () => {
  const response = await fetch(`${baseUrl}/person-tracks`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey },
    body: JSON.stringify({
      device_id: cameraDeviceId,
      track_id: "camera-session-7-track-13",
      event_type: "moved",
      employee_id: "IOTTEST001",
      snapshot_url: "https://example.test/frame.jpg",
    }),
  });

  assert.equal(response.status, 422);
  const trackCount = db.prepare("SELECT COUNT(*) AS count FROM iot_person_track_events").get() as { count: number };
  assert.equal(trackCount.count, 1);
});

test("does not accept person tracking events from non-camera IoT devices", async () => {
  const response = await fetch(`${baseUrl}/person-tracks`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({
      device_id: deviceId,
      track_id: "sensor-session-track-1",
      event_type: "entered",
    }),
  });

  assert.equal(response.status, 422);
  const trackCount = db.prepare("SELECT COUNT(*) AS count FROM iot_person_track_events").get() as { count: number };
  assert.equal(trackCount.count, 1);
});

test("records attendance only for a matched employee and preserves actual confidence", async () => {
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey, Authorization: `Bearer ${employeeToken}` },
    body: JSON.stringify({ device_id: cameraDeviceId, employee_name: "spoofed", method: "face_id", confidence: 0 }),
  });
  const result = await response.json() as { success: boolean; employee_name?: string };
  const event = db.prepare("SELECT employee_id, employee_name, confidence, snapshot_url FROM iot_attendance_events WHERE device_id = ? ORDER BY id DESC LIMIT 1")
    .get(cameraDeviceId) as { employee_id: string; employee_name: string; confidence: number; snapshot_url: string | null };

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.employee_name, "IoT HTTP Test User");
  assert.equal(event.employee_id, String(employeeId));
  assert.equal(event.employee_name, "IoT HTTP Test User");
  assert.equal(event.confidence, 0);
  assert.equal(event.snapshot_url, null);
});

test("rolls back the attendance event if the HR attendance write fails", async () => {
  const rollbackEmployeeId = Number(db.prepare(`
    INSERT INTO users (username, password, name, role, staff_code)
    VALUES (?, ?, ?, ?, ?)
  `).run("iot-http-rollback-user", "not-used", "IoT Rollback User", "staff", "IOTROLLBACK001").lastInsertRowid);
  const rollbackSessionId = "iot-http-rollback-session";
  assert.equal(AuthService.claimLoginSession(rollbackEmployeeId, rollbackSessionId, testNow() + 60_000), true);
  const rollbackToken = AuthService.generateJwtToken({
    id: rollbackEmployeeId,
    username: "iot-http-rollback-user",
    name: "IoT Rollback User",
    role: "staff",
    staff_code: "IOTROLLBACK001",
    account_type: "INTERNAL",
  }, rollbackSessionId);
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };

  db.exec(`
    CREATE TRIGGER fail_test_hr_attendance_insert
    BEFORE INSERT ON hr_attendance
    BEGIN
      SELECT RAISE(ABORT, 'test attendance persistence failure');
    END;
  `);
  try {
    const response = await fetch(`${baseUrl}/attendance`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": cameraApiKey, Authorization: `Bearer ${rollbackToken}` },
      body: JSON.stringify({ device_id: cameraDeviceId, method: "face_id" }),
    });
    const result = await response.json() as { success: boolean };
    const eventCountAfter = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
      .get(cameraDeviceId) as { count: number };
    const attendance = db.prepare("SELECT COUNT(*) AS count FROM hr_attendance WHERE employee_id = ?")
      .get(String(rollbackEmployeeId)) as { count: number };

    assert.equal(response.status, 500);
    assert.equal(result.success, false);
    assert.equal(eventCountAfter.count, eventCountBefore.count);
    assert.equal(attendance.count, 0);
  } finally {
    db.exec("DROP TRIGGER IF EXISTS fail_test_hr_attendance_insert");
    AuthService.revokeLoginSession(rollbackEmployeeId);
    db.prepare("DELETE FROM users WHERE id = ?").run(String(rollbackEmployeeId));
  }
});

test("rejects attendance writes from an authenticated non-attendance device", async () => {
  const attendanceCountBefore = db.prepare("SELECT COUNT(*) AS count FROM hr_attendance WHERE employee_id = ?")
    .get(String(employeeId)) as { count: number };
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(deviceId) as { count: number };
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ device_id: deviceId, employee_id: "IOTTEST001", method: "rfid" }),
  });
  const result = await response.json() as { success: boolean };
  const attendance = db.prepare("SELECT COUNT(*) AS count FROM hr_attendance WHERE employee_id = ?")
    .get(String(employeeId)) as { count: number };
  const events = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(deviceId) as { count: number };

  assert.equal(response.status, 403);
  assert.equal(result.success, false);
  assert.equal(attendance.count, attendanceCountBefore.count);
  assert.equal(events.count, eventCountBefore.count);
});

test("rejects a caller-supplied employee identifier that differs from the authenticated employee", async () => {
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey, Authorization: `Bearer ${employeeToken}` },
    body: JSON.stringify({ device_id: cameraDeviceId, employee_id: "UNKNOWN-EMPLOYEE", method: "face_id" }),
  });

  assert.equal(response.status, 403);
  const eventCountAfter = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };
  assert.equal(eventCountAfter.count, eventCountBefore.count);
});

test("rejects attendance without an independently authenticated employee session", async () => {
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey },
    body: JSON.stringify({
      device_id: cameraDeviceId,
      employee_name: "IoT HTTP Test User",
      method: "face_id",
    }),
  });
  const result = await response.json() as { success: boolean };
  const eventCountAfter = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };

  assert.equal(response.status, 401);
  assert.equal(result.success, false);
  assert.equal(eventCountAfter.count, eventCountBefore.count);
});

test("rejects attendance from a customer account even when the device key is valid", async () => {
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey, Authorization: `Bearer ${clientToken}` },
    body: JSON.stringify({ device_id: cameraDeviceId, method: "face_id" }),
  });
  const result = await response.json() as { success: boolean };
  const eventCountAfter = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };

  assert.equal(response.status, 403);
  assert.equal(result.success, false);
  assert.equal(eventCountAfter.count, eventCountBefore.count);
});

test("does not let an authenticated employee submit attendance for another employee", async () => {
  const eventCountBefore = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };
  const response = await fetch(`${baseUrl}/attendance`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": cameraApiKey, Authorization: `Bearer ${employeeToken}` },
    body: JSON.stringify({ device_id: cameraDeviceId, employee_id: "ANOTHER-EMPLOYEE", employee_name: "IoT HTTP Test User", method: "face_id" }),
  });
  const result = await response.json() as { success: boolean };
  const eventCountAfter = db.prepare("SELECT COUNT(*) AS count FROM iot_attendance_events WHERE device_id = ?")
    .get(cameraDeviceId) as { count: number };

  assert.equal(response.status, 403);
  assert.equal(result.success, false);
  assert.equal(eventCountAfter.count, eventCountBefore.count);
});

test("deduplicates an active automation alert while its condition remains true", async () => {
  for (let index = 0; index < 2; index += 1) {
    const response = await fetch(`${baseUrl}/telemetry`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ device_id: deviceId, temperature: 0 }),
    });
    assert.equal(response.status, 200);
  }

  const alertCount = db.prepare("SELECT COUNT(*) AS count FROM iot_alerts WHERE id = 'EXEC-RULE-HTTP-TEST' AND status = 'active'").get() as { count: number };
  assert.equal(alertCount.count, 1);
});

test("fires changes rules only after a real sensor-value change", async () => {
  db.prepare(`
    INSERT INTO iot_rules (id, name, triggerDevice, triggerParam, operator, triggerValue, actionDevice, actionCommand, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run("RULE-CHANGE-HTTP-TEST", "Humidity change test", deviceId, "humidity", "changes", "", deviceId, "TEST_ACTION");

  const postHumidity = (humidity: number) => fetch(`${baseUrl}/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ device_id: deviceId, humidity }),
  });
  await postHumidity(0);
  const firstReadingAlerts = db.prepare("SELECT COUNT(*) AS count FROM iot_alerts WHERE id = 'EXEC-RULE-CHANGE-HTTP-TEST'").get() as { count: number };
  assert.equal(firstReadingAlerts.count, 0);

  await postHumidity(1);
  await postHumidity(1);
  const changedReadingAlerts = db.prepare("SELECT COUNT(*) AS count FROM iot_alerts WHERE id = 'EXEC-RULE-CHANGE-HTTP-TEST' AND status = 'active'").get() as { count: number };
  assert.equal(changedReadingAlerts.count, 1);
});