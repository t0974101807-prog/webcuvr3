import dotenv from "dotenv";
dotenv.config();

const requestedSessionSecret = process.env.SESSION_SECRET?.trim();
const isProduction = (process.env.NODE_ENV || "development").toLowerCase() === "production";

if (!requestedSessionSecret && isProduction) {
  throw new Error("SESSION_SECRET must be configured in production environment");
}

export const config = {
  PORT: Number(process.env.PORT) || 3001,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  AI_ENABLED: process.env.AI_ENABLED !== "false",
  SESSION_SECRET: requestedSessionSecret || "development-local-secret-change-me",
  BANK_WEBHOOK_SECRET: process.env.BANK_WEBHOOK_SECRET || "",
  BANK_ACCOUNT_NUMBER: process.env.BANK_ACCOUNT_NUMBER || "",
  BANK_ACCOUNT_HOLDER: process.env.BANK_ACCOUNT_HOLDER || "",
  NODE_ENV: process.env.NODE_ENV || "development",
};
