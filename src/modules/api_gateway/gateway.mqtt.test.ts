import assert from "node:assert/strict";
import { testNow } from "../../testUtils/testClock";
import crypto from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-gateway-mqtt-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.MQTT_URL = "";
process.env.API_GATEWAY_WEBHOOK_SECRET = "gateway-test-webhook-secret";
process.env.ADMIN_INITIAL_PASSWORD ||= crypto.randomBytes(32).toString("hex");

const [{ default: db }, { default: gatewayRouter }, { AuthService }] = await Promise.all([
  import("../../db/database"),
  import("./gateway.routes"),
  import("../auth/auth.service"),
]);

const adminId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role)
  VALUES (?, ?, ?, ?)
`).run("mqtt-gateway-admin", "not-used", "MQTT Gateway Admin", "admin").lastInsertRowid);
const sessionId = "mqtt-gateway-admin-session";
assert.equal(AuthService.claimLoginSession(adminId, sessionId, testNow() + 60_000), true);
const token = AuthService.generateJwtToken({
  id: adminId,
  username: "mqtt-gateway-admin",
  name: "MQTT Gateway Admin",
  role: "admin",
}, sessionId);
const controllerId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role)
  VALUES (?, ?, ?, ?)
`).run("mqtt-gateway-controller", "not-used", "MQTT Gateway Controller", "controller").lastInsertRowid);
const controllerSessionId = "mqtt-gateway-controller-session";
assert.equal(AuthService.claimLoginSession(controllerId, controllerSessionId, testNow() + 60_000), true);
const controllerToken = AuthService.generateJwtToken({
  id: controllerId,
  username: "mqtt-gateway-controller",
  name: "MQTT Gateway Controller",
  role: "controller",
}, controllerSessionId);
const directorId = Number(db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("gateway-permission-director", "not-used", "Gateway Permission Director", "director").lastInsertRowid);
const directorSessionId = "gateway-permission-director-session";
assert.equal(AuthService.claimLoginSession(directorId, directorSessionId, testNow() + 60_000), true);
const directorToken = AuthService.generateJwtToken({
  id: directorId,
  username: "gateway-permission-director",
  name: "Gateway Permission Director",
  role: "director",
  account_type: "INTERNAL",
}, directorSessionId);

const app = express();
app.use(express.json());
app.use(gatewayRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;
const headers = {
  "content-type": "application/json",
  Authorization: `Bearer ${token}`,
};

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("returns actual broker state and only the supported MQTT event topics", async () => {
  const response = await fetch(`${baseUrl}/api/v1/mqtt/topics`, { headers });
  const result = await response.json() as {
    success: boolean;
    status: string;
    data: Array<{ topic: string; allowed: boolean }>;
  };

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.status, "not_configured");
  assert.deepEqual(result.data, [
    { topic: "system/heartbeat", allowed: true },
    { topic: "system/alerts", allowed: true },
  ]);
});

test("rejects command topics from the generic MQTT publish endpoint", async () => {
  const response = await fetch(`${baseUrl}/api/v1/mqtt/publish`, {
    method: "POST",
    headers,
    body: JSON.stringify({ topic: "devices/door-1/commands", payload: { action: "UNLOCK" } }),
  });
  const result = await response.json() as { success: boolean; status: string };

  assert.equal(response.status, 422);
  assert.equal(result.success, false);
  assert.equal(result.status, "MQTT_TOPIC_NOT_ALLOWED");
});

test("does not allow controller-only access to publish MQTT application events", async () => {
  const response = await fetch(`${baseUrl}/api/v1/mqtt/publish`, {
    method: "POST",
    headers: {
      ...headers,
      Authorization: `Bearer ${controllerToken}`,
    },
    body: JSON.stringify({ topic: "system/alerts", payload: { level: "info", message: "not authorized" } }),
  });

  assert.equal(response.status, 403);
});

test("API Gateway case operations follow director role permissions", async () => {
  const unauthenticatedOptions = await fetch(`${baseUrl}/api/v1/cases`, { method: "OPTIONS" });
  assert.equal(unauthenticatedOptions.status, 401);

  const allowedOptions = await fetch(`${baseUrl}/api/v1/cases`, {
    method: "OPTIONS",
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(allowedOptions.status, 204);
  assert.match(allowedOptions.headers.get("allow") || "", /HEAD, OPTIONS/);

  const allowedByDefault = await fetch(`${baseUrl}/api/v1/cases`, {
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(allowedByDefault.status, 200);

  const allowedHead = await fetch(`${baseUrl}/api/v1/cases`, {
    method: "HEAD",
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(allowedHead.status, 200);
  assert.match(allowedHead.headers.get("x-total-count") || "", /^\d+$/);

  db.prepare(`
    UPDATE role_permissions
    SET viewAllRecords = 0, editAllRecords = 0, editPersonalRecords = 0,
        deleteRecords = 0, manageUsers = 0
    WHERE role = 'director'
  `).run();

  const deniedRead = await fetch(`${baseUrl}/api/v1/cases`, {
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(deniedRead.status, 403);

  const deniedHead = await fetch(`${baseUrl}/api/v1/cases`, {
    method: "HEAD",
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(deniedHead.status, 403);
  assert.equal(deniedHead.headers.has("x-total-count"), false);

  const deniedCreate = await fetch(`${baseUrl}/api/v1/cases`, {
    method: "POST",
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
    body: JSON.stringify({ name: "Unauthorized case", client: "Unauthorized client" }),
  });
  assert.equal(deniedCreate.status, 403);

  const deniedUserList = await fetch(`${baseUrl}/api/v1/users`, {
    headers: { ...headers, Authorization: `Bearer ${directorToken}` },
  });
  assert.equal(deniedUserList.status, 403);
});

test("rejects invalid application event payloads before attempting broker delivery", async () => {
  const response = await fetch(`${baseUrl}/api/v1/mqtt/publish`, {
    method: "POST",
    headers,
    body: JSON.stringify({ topic: "system/alerts", payload: { level: "critical", message: "alert", secret: "do-not-publish" } }),
  });
  const result = await response.json() as { success: boolean; status: string };

  assert.equal(response.status, 422);
  assert.equal(result.success, false);
  assert.equal(result.status, "MQTT_PAYLOAD_INVALID");
});

test("does not claim an application event was published when the broker is unconfigured", async () => {
  const response = await fetch(`${baseUrl}/api/v1/mqtt/publish`, {
    method: "POST",
    headers,
    body: JSON.stringify({ topic: "system/alerts", payload: { level: "info", message: "Integration test event" } }),
  });
  const result = await response.json() as { success: boolean; status: string };

  assert.equal(response.status, 503);
  assert.equal(result.success, false);
  assert.equal(result.status, "MQTT_NOT_CONFIGURED");
});

test("accepts a valid signed inbound webhook without requiring an interactive user token", async () => {
  const timestamp = Math.floor(testNow() / 1000).toString();
  const payload = { event: "synthetic.test", data: { id: "test-entity-1" } };
  const signature = crypto
    .createHmac("sha256", process.env.API_GATEWAY_WEBHOOK_SECRET!)
    .update(`${timestamp}.${JSON.stringify(payload)}`)
    .digest("hex");
  const response = await fetch(`${baseUrl}/api/v1/webhooks/inbound`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-signature": signature,
      "x-webhook-timestamp": timestamp,
    },
    body: JSON.stringify(payload),
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json() as { success: boolean }).success, true);
});

test("rejects replaying the same signed inbound webhook", async () => {
  const timestamp = Math.floor(testNow() / 1000).toString();
  const payload = { event: "synthetic.replay-test", data: { id: "test-entity-replay" } };
  const signature = crypto
    .createHmac("sha256", process.env.API_GATEWAY_WEBHOOK_SECRET!)
    .update(`${timestamp}.${JSON.stringify(payload)}`)
    .digest("hex");
  const request = () => fetch(`${baseUrl}/api/v1/webhooks/inbound`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-signature": signature,
      "x-webhook-timestamp": timestamp,
    },
    body: JSON.stringify(payload),
  });

  assert.equal((await request()).status, 200);
  assert.equal((await request()).status, 409);
});

test("fails closed when no API Gateway webhook secret is configured", async () => {
  const configuredSecret = process.env.API_GATEWAY_WEBHOOK_SECRET;
  delete process.env.API_GATEWAY_WEBHOOK_SECRET;
  try {
    const response = await fetch(`${baseUrl}/api/v1/webhooks/inbound`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": "0".repeat(64),
        "x-webhook-timestamp": Math.floor(testNow() / 1000).toString(),
      },
      body: JSON.stringify({ event: "synthetic.unconfigured" }),
    });
    const body = await response.json() as { error: { code: string } };

    assert.equal(response.status, 503);
    assert.equal(body.error.code, "WEBHOOK_NOT_CONFIGURED");
  } finally {
    if (configuredSecret) process.env.API_GATEWAY_WEBHOOK_SECRET = configuredSecret;
  }
});

test("does not expose gateway signing secrets in configuration responses", async () => {
  const response = await fetch(`${baseUrl}/api/v1/webhooks/config`, { headers });
  const configBody = await response.json() as { data: { secret?: string; secretConfigured?: boolean } };
  const dashboardResponse = await fetch(`${baseUrl}/api/v1/gateway/dashboard`, { headers });
  const dashboardBody = await dashboardResponse.text();

  assert.equal(response.status, 200);
  assert.equal(configBody.data.secret, undefined);
  assert.equal(configBody.data.secretConfigured, true);
  assert.equal(dashboardResponse.status, 200);
  assert.equal(dashboardBody.includes(process.env.API_GATEWAY_WEBHOOK_SECRET!), false);
  assert.equal(dashboardBody.includes("legal_os_webhook_hmac_secret"), false);
  assert.equal(dashboardBody.includes("legal_os_super_secret_key"), false);
});

test("rejects attempts to change secrets through the protection-rule toggle", async () => {
  const response = await fetch(`${baseUrl}/api/v1/gateway/toggle-rule`, {
    method: "POST",
    headers,
    body: JSON.stringify({ rule: "webhook_secret", status: false }),
  });

  assert.equal(response.status, 400);
});
