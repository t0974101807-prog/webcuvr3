import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { configureAppMode } from "./appMode";
dotenv.config();
const appMode = configureAppMode();

const configuredSessionSecret = process.env.SESSION_SECRET?.trim();
const isProduction = process.env.NODE_ENV === "production";
const configuredCorsOrigins = (process.env.CORS_ORIGIN || process.env.APP_URL || "")
  .split(",")
  .map(origin => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
if (configuredCorsOrigins.includes("*")) {
  throw new Error("CORS_ORIGIN must contain explicit origins; wildcard origins are not allowed.");
}
const corsOrigins = new Set([
  ...configuredCorsOrigins,
  "capacitor://localhost",
  "https://localhost",
  "tauri://localhost",
  "https://tauri.localhost",
  ...(isProduction ? [] : [
    "http://localhost",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173"
  ])
]);
const hasProductionSessionSecret = Boolean(
  configuredSessionSecret
  && configuredSessionSecret.length >= 32
  && !/^(lawfirm_secret|secret|replace|change_me|your_)/i.test(configuredSessionSecret)
);

if (isProduction && !hasProductionSessionSecret) {
  throw new Error("SESSION_SECRET must be configured with a unique secret of at least 32 characters in production.");
}
if (isProduction && configuredCorsOrigins.length === 0) {
  throw new Error("CORS_ORIGIN or APP_URL must be configured in production.");
}

const sessionSecret = configuredSessionSecret || randomBytes(32).toString("hex");
const configuredPort = Number(process.env.PORT);

export const config = {
  APP_MODE: appMode,
  PORT: Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 3000,
  HOST: process.env.HOST || "0.0.0.0",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  AI_SECRETS_ENCRYPTION_KEY: process.env.AI_SECRETS_ENCRYPTION_KEY || "",
  AI_ENABLED: process.env.AI_ENABLED !== "false",
  HERMES_API_URL: (process.env.HERMES_API_URL || "").replace(/\/+$/, ""),
  HERMES_API_KEY: process.env.HERMES_API_KEY || "",
  HERMES_MODEL: process.env.HERMES_MODEL || "gpt-4o-mini",
  HERMES_PROVIDER: process.env.HERMES_PROVIDER || "openai",
  AGENT_RUNTIME_API_URL: (process.env.AGENT_RUNTIME_API_URL || "").replace(/\/+$/, ""),
  AGENT_RUNTIME_API_KEY: process.env.AGENT_RUNTIME_API_KEY || "",
  AGENT_REACH_API_URL: (process.env.AGENT_REACH_API_URL || "https://agent-reach.ai").replace(/\/+$/, ""),
  AGENT_REACH_API_KEY: process.env.AGENT_REACH_API_KEY || "",
  AGENT_REACH_MAX_CHARGE_MICRO_USD: Number(process.env.AGENT_REACH_MAX_CHARGE_MICRO_USD) || 20000,
  OLLAMA_BASE_URL: (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, ""),
  MQTT_URL: process.env.MQTT_URL || "",
  MQTT_USERNAME: process.env.MQTT_USERNAME || "",
  MQTT_PASSWORD: process.env.MQTT_PASSWORD || "",
  MQTT_CLIENT_ID: process.env.MQTT_CLIENT_ID || "",
  MQTT_TOPIC_PREFIX: process.env.MQTT_TOPIC_PREFIX || "legalos/v1",
  MQTT_COMMAND_TIMEOUT_MS: process.env.MQTT_COMMAND_TIMEOUT_MS || "8000",
  MQTT_CA_CERT_PATH: process.env.MQTT_CA_CERT_PATH || "",
  MQTT_CLIENT_CERT_PATH: process.env.MQTT_CLIENT_CERT_PATH || "",
  MQTT_CLIENT_KEY_PATH: process.env.MQTT_CLIENT_KEY_PATH || "",
  SESSION_SECRET: sessionSecret,
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASSWORD: process.env.SMTP_PASSWORD || "",
  SMTP_FROM: process.env.SMTP_FROM || "",
  CORS_ORIGINS: Array.from(corsOrigins),
  BANK_WEBHOOK_SECRET: process.env.BANK_WEBHOOK_SECRET || "",
  BANK_ACCOUNT_NUMBER: process.env.BANK_ACCOUNT_NUMBER || "",
  BANK_ACCOUNT_HOLDER: process.env.BANK_ACCOUNT_HOLDER || "",
  BANK_ID: process.env.BANK_ID || "",
  BANK_NAME: process.env.BANK_NAME || "",
  COMPANY_NAME: process.env.COMPANY_NAME || "",
  BANK_QR_TEMPLATE: process.env.BANK_QR_TEMPLATE || "compact2",
  LIVEKIT_URL: process.env.LIVEKIT_URL || "",
  LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY || "",
  LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET || "",
  NODE_ENV: process.env.NODE_ENV || "development",
};
