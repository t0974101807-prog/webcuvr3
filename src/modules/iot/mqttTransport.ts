import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import mqtt, { type IClientOptions, type MqttClient } from "mqtt";
import { config } from "../../config/env";
import { resolveMqttConfig, type MqttConfig, type MqttConfigResult } from "./mqttConfig";

export type MqttTransportState = "not_configured" | "misconfigured" | "disconnected" | "connecting" | "connected" | "degraded";

export type MqttTransportStatus = {
  configured: boolean;
  state: MqttTransportState;
  topicPrefix?: string;
  lastConnectedAt?: string;
};

export type DeviceCommandAck = {
  commandId: string;
  deviceId: string;
  status: "completed" | "failed";
  message?: string;
  completedAt?: string;
  result?: Record<string, unknown>;
};

export type DeviceCommand = {
  deviceId: string;
  action: string;
  payload?: Record<string, unknown>;
};

export class MqttTransportError extends Error {
  constructor(
    message: string,
    readonly code: "MQTT_NOT_CONFIGURED" | "MQTT_UNAVAILABLE" | "MQTT_COMMAND_TIMEOUT" | "MQTT_COMMAND_OUTCOME_UNKNOWN" | "MQTT_PUBLISH_FAILED" | "MQTT_INVALID_COMMAND"
  ) {
    super(message);
    this.name = "MqttTransportError";
  }
}

type PendingCommand = {
  deviceId: string;
  resolve: (ack: DeviceCommandAck) => void;
  reject: (error: MqttTransportError) => void;
  timer: NodeJS.Timeout;
};

type ClientFactory = (url: string, options: IClientOptions) => MqttClient;

const deviceSegmentPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const eventTopicPattern = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;
const MAX_EVENT_PAYLOAD_BYTES = 16 * 1024;
const defaultConfigResult = resolveMqttConfig({
  NODE_ENV: config.NODE_ENV,
  MQTT_URL: config.MQTT_URL,
  MQTT_USERNAME: config.MQTT_USERNAME,
  MQTT_PASSWORD: config.MQTT_PASSWORD,
  MQTT_CLIENT_ID: config.MQTT_CLIENT_ID,
  MQTT_TOPIC_PREFIX: config.MQTT_TOPIC_PREFIX,
  MQTT_COMMAND_TIMEOUT_MS: config.MQTT_COMMAND_TIMEOUT_MS,
  MQTT_CA_CERT_PATH: config.MQTT_CA_CERT_PATH,
  MQTT_CLIENT_CERT_PATH: config.MQTT_CLIENT_CERT_PATH,
  MQTT_CLIENT_KEY_PATH: config.MQTT_CLIENT_KEY_PATH
}, config.NODE_ENV);

export class MqttTransport {
  private readonly resolvedConfig: MqttConfigResult;
  private readonly clientFactory: ClientFactory;
  private client: MqttClient | null = null;
  private state: MqttTransportState;
  private lastConnectedAt: string | undefined;
  private readyWaiters: Array<{ resolve: () => void; reject: (error: MqttTransportError) => void }> = [];
  private pendingCommands = new Map<string, PendingCommand>();

  constructor(
    resolvedConfig: MqttConfigResult = defaultConfigResult,
    clientFactory: ClientFactory = (url, options) => mqtt.connect(url, options)
  ) {
    this.resolvedConfig = resolvedConfig;
    this.clientFactory = clientFactory;
    this.state = resolvedConfig.state === "configured"
      ? "disconnected"
      : resolvedConfig.state;
  }

  getStatus(): MqttTransportStatus {
    if (this.resolvedConfig.state === "not_configured") {
      return { configured: false, state: "not_configured" };
    }
    if (this.resolvedConfig.state === "misconfigured") {
      return { configured: false, state: "misconfigured" };
    }
    return {
      configured: true,
      state: this.state,
      topicPrefix: this.resolvedConfig.config.topicPrefix,
      lastConnectedAt: this.lastConnectedAt
    };
  }

  async start(): Promise<MqttTransportStatus> {
    if (this.resolvedConfig.state === "not_configured") return this.getStatus();
    if (this.resolvedConfig.state === "misconfigured") {
      throw new MqttTransportError(this.resolvedConfig.error, "MQTT_NOT_CONFIGURED");
    }
    await this.ensureConnected();
    return this.getStatus();
  }

  async sendDeviceCommand(command: DeviceCommand): Promise<DeviceCommandAck> {
    const config = this.getConfiguredOptions();
    const payload = command.payload;
    const payloadKeys = payload && typeof payload === "object" && !Array.isArray(payload)
      ? Object.keys(payload).sort()
      : [];
    if (
      !deviceSegmentPattern.test(command.deviceId)
      || command.action !== "RELAY_SET"
      || !payload
      || Array.isArray(payload)
      || typeof payload !== "object"
      || payloadKeys.length !== 2
      || payloadKeys[0] !== "pin"
      || payloadKeys[1] !== "state"
      || typeof payload.pin !== "number"
      || !Number.isSafeInteger(payload.pin)
      || payload.pin < 0
      || payload.pin > 999
      || (payload.state !== "ON" && payload.state !== "OFF")
    ) {
      throw new MqttTransportError(
        "Only RELAY_SET with an integer pin and ON/OFF state is supported by the current device contract.",
        "MQTT_INVALID_COMMAND"
      );
    }

    await this.ensureConnected();
    const client = this.client;
    if (!client || !client.connected) {
      throw new MqttTransportError("MQTT broker is not connected.", "MQTT_UNAVAILABLE");
    }

    const commandId = randomUUID();
    const topic = `${config.topicPrefix}/devices/${command.deviceId}/commands`;
    const body = JSON.stringify({
      commandId,
      deviceId: command.deviceId,
      action: command.action,
      payload,
      issuedAt: new Date().toISOString()
    });

    return new Promise<DeviceCommandAck>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCommands.delete(commandId);
        reject(new MqttTransportError(
          "No final device acknowledgement arrived before the command deadline; the physical outcome is unknown.",
          "MQTT_COMMAND_TIMEOUT"
        ));
      }, config.commandTimeoutMs);
      this.pendingCommands.set(commandId, { deviceId: command.deviceId, resolve, reject, timer });
      client.publish(topic, body, { qos: 1, retain: false }, (error) => {
        if (!error) return;
        const pending = this.pendingCommands.get(commandId);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pendingCommands.delete(commandId);
        pending.reject(new MqttTransportError("The MQTT broker rejected the command publish.", "MQTT_PUBLISH_FAILED"));
      });
    });
  }

  async publishApplicationEvent(relativeTopic: string, payload: unknown): Promise<void> {
    const config = this.getConfiguredOptions();
    if (!eventTopicPattern.test(relativeTopic) || relativeTopic.startsWith("devices/")) {
      throw new MqttTransportError("Only named application event topics may be published through this endpoint.", "MQTT_INVALID_COMMAND");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new MqttTransportError("MQTT event payload must be a JSON object.", "MQTT_INVALID_COMMAND");
    }
    let message: string;
    try {
      const serialized = JSON.stringify(payload);
      if (typeof serialized !== "string") {
        throw new TypeError("Payload did not serialize to JSON.");
      }
      message = serialized;
    } catch {
      throw new MqttTransportError("MQTT event payload must be JSON serializable.", "MQTT_INVALID_COMMAND");
    }
    if (Buffer.byteLength(message, "utf8") > MAX_EVENT_PAYLOAD_BYTES) {
      throw new MqttTransportError("MQTT event payload exceeds the 16 KB limit.", "MQTT_INVALID_COMMAND");
    }

    await this.ensureConnected();
    const client = this.client;
    if (!client || !client.connected) {
      throw new MqttTransportError("MQTT broker is not connected.", "MQTT_UNAVAILABLE");
    }

    await new Promise<void>((resolve, reject) => {
      client.publish(`${config.topicPrefix}/events/${relativeTopic}`, message, { qos: 1, retain: false }, (error) => {
        if (error) {
          reject(new MqttTransportError("The MQTT broker rejected the event publish.", "MQTT_PUBLISH_FAILED"));
          return;
        }
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    for (const pending of this.pendingCommands.values()) {
      clearTimeout(pending.timer);
      pending.reject(new MqttTransportError(
        "MQTT transport stopped before a final device acknowledgement; the physical outcome is unknown.",
        "MQTT_COMMAND_OUTCOME_UNKNOWN"
      ));
    }
    this.pendingCommands.clear();
    const client = this.client;
    this.client = null;
    this.state = this.resolvedConfig.state === "configured" ? "disconnected" : this.state;
    this.rejectReadyWaiters(new MqttTransportError(
      "MQTT transport stopped before the broker connection became ready.",
      "MQTT_UNAVAILABLE"
    ));
    if (!client) return;
    await new Promise<void>((resolve) => client.end(false, {}, () => resolve()));
  }

  private getConfiguredOptions(): MqttConfig {
    if (this.resolvedConfig.state === "not_configured") {
      throw new MqttTransportError("MQTT_URL is not configured.", "MQTT_NOT_CONFIGURED");
    }
    if (this.resolvedConfig.state === "misconfigured") {
      throw new MqttTransportError(this.resolvedConfig.error, "MQTT_NOT_CONFIGURED");
    }
    return this.resolvedConfig.config;
  }

  private async ensureConnected(): Promise<void> {
    const config = this.getConfiguredOptions();
    if (this.client?.connected && this.state === "connected") return;
    if (!this.client) this.createClient(config);
    if (this.client?.connected && this.state === "connected") return;

    const timeoutMs = Math.max(10000, config.commandTimeoutMs);
    await new Promise<void>((resolve, reject) => {
      const waiter = { resolve, reject };
      this.readyWaiters.push(waiter);
      const timer = setTimeout(() => {
        this.readyWaiters = this.readyWaiters.filter((item) => item !== waiter);
        this.state = "degraded";
        reject(new MqttTransportError("MQTT broker did not become ready before the connection deadline.", "MQTT_UNAVAILABLE"));
      }, timeoutMs);
      waiter.resolve = () => {
        clearTimeout(timer);
        resolve();
      };
      waiter.reject = (error) => {
        clearTimeout(timer);
        reject(error);
      };
    });
  }

  private createClient(config: MqttConfig): void {
    const tlsOptions: Pick<IClientOptions, "ca" | "cert" | "key"> = {};
    try {
      if (config.caCertPath) tlsOptions.ca = readFileSync(config.caCertPath);
      if (config.clientCertPath && config.clientKeyPath) {
        tlsOptions.cert = readFileSync(config.clientCertPath);
        tlsOptions.key = readFileSync(config.clientKeyPath);
      }
    } catch (error) {
      this.state = "misconfigured";
      throw new MqttTransportError(
        `Unable to load configured MQTT TLS certificate files: ${error instanceof Error ? error.message : "file access failed"}`,
        "MQTT_NOT_CONFIGURED"
      );
    }

    this.state = "connecting";
    const client = this.clientFactory(config.url, {
      clientId: config.clientId,
      username: config.username,
      password: config.password,
      clean: true,
      connectTimeout: 10000,
      reconnectPeriod: 3000,
      rejectUnauthorized: true,
      ...tlsOptions
    });
    this.client = client;
    client.on("connect", () => {
      if (this.client !== client) return;
      const ackTopic = `${config.topicPrefix}/devices/+/acks`;
      client.subscribe(ackTopic, { qos: 1 }, (error) => {
        if (this.client !== client) return;
        if (error) {
          this.state = "degraded";
          this.rejectReadyWaiters(new MqttTransportError("Unable to subscribe to MQTT command acknowledgements.", "MQTT_UNAVAILABLE"));
          return;
        }
        this.state = "connected";
        this.lastConnectedAt = new Date().toISOString();
        this.resolveReadyWaiters();
      });
    });
    client.on("close", () => {
      if (this.client !== client) return;
      if (this.state !== "misconfigured") this.state = "disconnected";
    });
    client.on("error", (error) => {
      if (this.client !== client) return;
      this.state = "degraded";
      console.error("[IoT MQTT] Broker connection error:", error.message);
    });
    client.on("message", (topic, payload) => {
      if (this.client === client) this.handleAcknowledgement(config, topic, payload);
    });
  }

  private handleAcknowledgement(config: MqttConfig, topic: string, payload: Buffer): void {
    const match = topic.match(new RegExp(`^${escapeRegExp(config.topicPrefix)}/devices/([^/]+)/acks$`));
    if (!match) return;

    let acknowledgement: unknown;
    if (payload.length > 16 * 1024) {
      console.warn("[IoT MQTT] Ignored oversized command acknowledgement.");
      return;
    }
    try {
      acknowledgement = JSON.parse(payload.toString("utf8"));
    } catch {
      console.warn("[IoT MQTT] Ignored malformed command acknowledgement.");
      return;
    }
    if (!acknowledgement || typeof acknowledgement !== "object") return;

    const ack = acknowledgement as Record<string, unknown>;
    if (typeof ack.commandId !== "string" || typeof ack.deviceId !== "string" ||
      ack.deviceId !== match[1] ||
      (ack.status !== "accepted" && ack.status !== "completed" && ack.status !== "failed")) {
      return;
    }

    const pending = this.pendingCommands.get(ack.commandId);
    if (!pending || pending.deviceId !== ack.deviceId) return;
    if (ack.status === "accepted") return;

    clearTimeout(pending.timer);
    this.pendingCommands.delete(ack.commandId);
    pending.resolve({
      commandId: ack.commandId,
      deviceId: ack.deviceId,
      status: ack.status,
      message: typeof ack.message === "string" ? ack.message.slice(0, 500) : undefined,
      completedAt: typeof ack.completedAt === "string" ? ack.completedAt : undefined,
      result: ack.result && typeof ack.result === "object" && !Array.isArray(ack.result)
        ? ack.result as Record<string, unknown>
        : undefined
    });
  }

  private resolveReadyWaiters(): void {
    const waiters = this.readyWaiters;
    this.readyWaiters = [];
    waiters.forEach((waiter) => waiter.resolve());
  }

  private rejectReadyWaiters(error: MqttTransportError): void {
    const waiters = this.readyWaiters;
    this.readyWaiters = [];
    waiters.forEach((waiter) => waiter.reject(error));
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const mqttTransport = new MqttTransport();
