import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import type { IClientOptions, MqttClient } from "mqtt";
import { resolveMqttConfig } from "./mqttConfig";
import { MqttTransport, MqttTransportError } from "./mqttTransport";

class FakeMqttClient extends EventEmitter {
  connected = false;
  emitFinalAck = true;
  subscriptions: string[] = [];
  publications: Array<{ topic: string; message: string; options: { qos: number; retain: boolean } }> = [];

  connect() {
    this.connected = true;
    this.emit("connect");
  }

  subscribe(topic: string, _options: unknown, callback: (error?: Error | null) => void) {
    this.subscriptions.push(topic);
    callback(null);
    return this;
  }

  publish(topic: string, message: string, options: { qos: number; retain: boolean }, callback: (error?: Error | null) => void) {
    this.publications.push({ topic, message, options });
    callback(null);
    if (!topic.endsWith("/commands")) return this;
    const command = JSON.parse(message) as { commandId: string; deviceId: string; action: string };
    const ackTopic = topic.replace("/commands", "/acks");
    this.emit("message", ackTopic, Buffer.from(JSON.stringify({
      commandId: `${command.commandId}-unmatched`,
      deviceId: `other-${command.deviceId}`,
      status: "completed",
      result: { state: "OFF" }
    })));
    this.emit("message", ackTopic, Buffer.from(JSON.stringify({
      commandId: command.commandId,
      deviceId: command.deviceId,
      status: "accepted"
    })));
    if (!this.emitFinalAck) return this;
    this.emit("message", ackTopic, Buffer.from(JSON.stringify({
      commandId: command.commandId,
      deviceId: command.deviceId,
      status: "completed",
      message: "Relay state changed",
      completedAt: new Date().toISOString(),
      result: command.action === "RELAY_SET" ? { state: "ON" } : undefined
    })));
    return this;
  }

  end(_force?: boolean, _options?: unknown, callback?: () => void) {
    this.connected = false;
    callback?.();
    return this;
  }

  on(event: string | symbol, listener: (...args: any[]) => void) {
    return super.on(event, listener);
  }
}

function makeTransport(timeoutMs = 1000, emitFinalAck = true) {
  let fakeClient: FakeMqttClient | undefined;
  let options: IClientOptions | undefined;
  const result = resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test:8883",
    MQTT_CLIENT_ID: "legalos-test",
    MQTT_TOPIC_PREFIX: "lawfirm/v1",
    MQTT_COMMAND_TIMEOUT_MS: String(timeoutMs),
  });
  assert.equal(result.state, "configured");
  if (result.state !== "configured") throw new Error("Test MQTT config should be valid.");

  const transport = new MqttTransport(result, (_url, clientOptions) => {
    options = clientOptions;
    fakeClient = new FakeMqttClient();
    fakeClient.emitFinalAck = emitFinalAck;
    setImmediate(() => fakeClient?.connect());
    return fakeClient as unknown as MqttClient;
  });
  return {
    transport,
    getClient: () => fakeClient,
    getOptions: () => options
  };
}

test("does not connect or issue commands without broker configuration", async () => {
  const transport = new MqttTransport(resolveMqttConfig({}));
  assert.deepEqual(transport.getStatus(), { configured: false, state: "not_configured" });
  await assert.rejects(
    transport.sendDeviceCommand({ deviceId: "relay-1", action: "RELAY_ON_1" }),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_NOT_CONFIGURED"
  );
});

test("connects securely, subscribes for acknowledgements, and waits for the matching device completion", async () => {
  const { transport, getClient, getOptions } = makeTransport();
  const result = await transport.sendDeviceCommand({
    deviceId: "relay-1",
    action: "RELAY_SET",
    payload: { pin: 1, state: "ON" }
  });

  const client = getClient();
  assert.equal(result.deviceId, "relay-1");
  assert.equal(result.status, "completed");
  assert.equal(result.result?.state, "ON");
  assert.equal(client?.subscriptions[0], "lawfirm/v1/devices/+/acks");
  assert.equal(client?.publications[0].topic, "lawfirm/v1/devices/relay-1/commands");
  assert.equal(client?.publications[0].options.qos, 1);
  assert.equal(client?.publications[0].options.retain, false);
  assert.equal(getOptions()?.rejectUnauthorized, true);
  assert.equal(transport.getStatus().state, "connected");
});

test("rejects invalid topic segments and action names before publishing", async () => {
  const { transport, getClient } = makeTransport();
  await assert.rejects(
    transport.sendDeviceCommand({ deviceId: "relay/1", action: "RELAY_ON" }),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_INVALID_COMMAND"
  );
  assert.equal(getClient(), undefined);
});

test("publishes bounded application events only under the events namespace", async () => {
  const { transport, getClient } = makeTransport();
  await transport.publishApplicationEvent("system/alerts", { level: "warning" });

  assert.equal(getClient()?.publications[0].topic, "lawfirm/v1/events/system/alerts");
  assert.equal(getClient()?.publications[0].options.qos, 1);
  assert.equal(getClient()?.publications[0].options.retain, false);
  await assert.rejects(
    transport.publishApplicationEvent("devices/door-1/commands", { action: "UNLOCK" }),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_INVALID_COMMAND"
  );
  await assert.rejects(
    transport.publishApplicationEvent("system/alerts", { message: "x".repeat(17 * 1024) }),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_INVALID_COMMAND"
  );
  await assert.rejects(
    transport.publishApplicationEvent("system/alerts", []),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_INVALID_COMMAND"
  );
});

test("stopping MQTT rejects pending connection attempts and ignores the stopped client", async () => {
  const result = resolveMqttConfig({
    MQTT_URL: "mqtts://broker.example.test:8883",
    MQTT_CLIENT_ID: "legalos-test",
  });
  assert.equal(result.state, "configured");
  if (result.state !== "configured") throw new Error("Test MQTT config should be valid.");

  let fakeClient: FakeMqttClient | undefined;
  const transport = new MqttTransport(result, () => {
    fakeClient = new FakeMqttClient();
    return fakeClient as unknown as MqttClient;
  });
  const starting = transport.start();
  await new Promise<void>((resolve) => setImmediate(resolve));
  await transport.stop();

  await assert.rejects(
    starting,
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_UNAVAILABLE"
  );
  fakeClient?.emit("connect");
  assert.equal(transport.getStatus().state, "disconnected");
});

test("accepted acknowledgements are not final and timed-out commands are not retried", async () => {
  const { transport, getClient } = makeTransport(1000, false);
  await assert.rejects(
    transport.sendDeviceCommand({ deviceId: "relay-1", action: "RELAY_SET", payload: { pin: 1, state: "ON" } }),
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_COMMAND_TIMEOUT"
  );
  assert.equal(getClient()?.publications.length, 1);
});

test("stopping with an unacknowledged command reports an unknown physical outcome", async () => {
  const { transport } = makeTransport(30000, false);
  const command = transport.sendDeviceCommand({
    deviceId: "relay-1",
    action: "RELAY_SET",
    payload: { pin: 1, state: "ON" }
  });
  await new Promise<void>((resolve) => setImmediate(resolve));
  await transport.stop();

  await assert.rejects(
    command,
    (error: unknown) => error instanceof MqttTransportError && error.code === "MQTT_COMMAND_OUTCOME_UNKNOWN"
  );
});
