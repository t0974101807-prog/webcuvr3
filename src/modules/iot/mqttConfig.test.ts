import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveMqttConfig } from "./mqttConfig";

test("leaves MQTT disabled when no broker URL is configured", () => {
  assert.deepEqual(resolveMqttConfig({ NODE_ENV: "production" }), { state: "not_configured" });
});

test("accepts TLS broker credentials from separate environment values", () => {
  const result = resolveMqttConfig({
    NODE_ENV: "production",
    MQTT_URL: "mqtts://broker.example.test:8883",
    MQTT_USERNAME: "legal-os",
    MQTT_PASSWORD: "not-embedded-in-url",
    MQTT_CLIENT_ID: "legalos-api-1",
    MQTT_TOPIC_PREFIX: "lawfirm/v1",
    MQTT_COMMAND_TIMEOUT_MS: "9000",
    MQTT_CA_CERT_PATH: "/run/secrets/mqtt-ca.pem",
    MQTT_CLIENT_CERT_PATH: "/run/secrets/mqtt-client.pem",
    MQTT_CLIENT_KEY_PATH: "/run/secrets/mqtt-client-key.pem",
  });

  assert.equal(result.state, "configured");
  if (result.state !== "configured") return;
  assert.equal(result.config.url, "mqtts://broker.example.test:8883");
  assert.equal(result.config.username, "legal-os");
  assert.equal(result.config.password, "not-embedded-in-url");
  assert.equal(result.config.topicPrefix, "lawfirm/v1");
  assert.equal(result.config.commandTimeoutMs, 9000);
  assert.equal(result.config.clientCertPath, "/run/secrets/mqtt-client.pem");
  assert.equal(result.config.clientKeyPath, "/run/secrets/mqtt-client-key.pem");
});

test("rejects insecure production URLs and credentials embedded in the URL", () => {
  assert.equal(
    resolveMqttConfig({ MQTT_URL: "mqtt://broker.example.test" }, "production").state,
    "misconfigured"
  );
  assert.equal(
    resolveMqttConfig({ MQTT_URL: "mqtts://user:password@broker.example.test" }).state,
    "misconfigured"
  );
});

test("rejects partial credentials, unsafe topic prefixes, and out-of-range timeouts", () => {
  assert.equal(resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test",
    MQTT_USERNAME: "service",
  }).state, "misconfigured");

  assert.equal(resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test",
    MQTT_TOPIC_PREFIX: "lawfirm/+/commands",
  }).state, "misconfigured");

  assert.equal(resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test",
    MQTT_COMMAND_TIMEOUT_MS: "250",
  }).state, "misconfigured");

  assert.equal(resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test",
    MQTT_CLIENT_ID: "device id with spaces",
  }).state, "misconfigured");
});
