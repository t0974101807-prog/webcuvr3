export type MqttConfig = {
  url: string;
  clientId: string;
  username?: string;
  password?: string;
  topicPrefix: string;
  commandTimeoutMs: number;
  caCertPath?: string;
  clientCertPath?: string;
  clientKeyPath?: string;
};

export type MqttConfigResult =
  | { state: "not_configured" }
  | { state: "misconfigured"; error: string }
  | { state: "configured"; config: MqttConfig };

type Environment = Record<string, string | undefined>;

const topicPrefixPattern = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

export function resolveMqttConfig(
  env: Environment = process.env,
  nodeEnv = env.NODE_ENV || "development"
): MqttConfigResult {
  const urlValue = env.MQTT_URL?.trim();
  if (!urlValue) return { state: "not_configured" };

  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    return { state: "misconfigured", error: "MQTT_URL must be a valid mqtt:// or mqtts:// URL." };
  }

  if (!["mqtt:", "mqtts:"].includes(url.protocol) || !url.hostname) {
    return { state: "misconfigured", error: "MQTT_URL must use the mqtt:// or mqtts:// scheme and include a host." };
  }
  if (url.username || url.password) {
    return { state: "misconfigured", error: "Do not embed MQTT credentials in MQTT_URL; use MQTT_USERNAME and MQTT_PASSWORD." };
  }
  if (nodeEnv === "production" && url.protocol !== "mqtts:") {
    return { state: "misconfigured", error: "MQTT_URL must use mqtts:// in production." };
  }

  const username = env.MQTT_USERNAME?.trim();
  const password = env.MQTT_PASSWORD;
  if (Boolean(username) !== Boolean(password)) {
    return { state: "misconfigured", error: "MQTT_USERNAME and MQTT_PASSWORD must be configured together." };
  }

  const topicPrefix = (env.MQTT_TOPIC_PREFIX || "legalos/v1").trim();
  if (!topicPrefixPattern.test(topicPrefix)) {
    return { state: "misconfigured", error: "MQTT_TOPIC_PREFIX may contain only alphanumeric, underscore, and hyphen topic segments." };
  }

  const commandTimeoutMs = env.MQTT_COMMAND_TIMEOUT_MS === undefined
    ? 8000
    : Number(env.MQTT_COMMAND_TIMEOUT_MS);
  if (!Number.isInteger(commandTimeoutMs) || commandTimeoutMs < 1000 || commandTimeoutMs > 30000) {
    return { state: "misconfigured", error: "MQTT_COMMAND_TIMEOUT_MS must be an integer from 1000 to 30000." };
  }

  const clientCertPath = env.MQTT_CLIENT_CERT_PATH?.trim() || undefined;
  const clientKeyPath = env.MQTT_CLIENT_KEY_PATH?.trim() || undefined;
  if (Boolean(clientCertPath) !== Boolean(clientKeyPath)) {
    return { state: "misconfigured", error: "MQTT_CLIENT_CERT_PATH and MQTT_CLIENT_KEY_PATH must be configured together." };
  }

  const clientId = env.MQTT_CLIENT_ID?.trim() || `legalos-backend-${process.pid}`;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(clientId)) {
    return { state: "misconfigured", error: "MQTT_CLIENT_ID may contain only letters, numbers, underscore, and hyphen (maximum 128 characters)." };
  }

  return {
    state: "configured",
    config: {
      url: url.toString(),
      clientId,
      username: username || undefined,
      password: username ? password : undefined,
      topicPrefix,
      commandTimeoutMs,
      caCertPath: env.MQTT_CA_CERT_PATH?.trim() || undefined,
      clientCertPath,
      clientKeyPath,
    }
  };
}
