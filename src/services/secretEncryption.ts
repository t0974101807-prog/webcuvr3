import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "../config/env";

const SECRET_PREFIX = "enc:v1:";
const LOCAL_PROVIDER_SENTINEL = "LOCAL_GATEWAY";

function getConfiguredEncryptionKey(): Buffer | null {
  const configuredKey = config.AI_SECRETS_ENCRYPTION_KEY.trim();
  if (!configuredKey) return null;

  return /^[a-f\d]{64}$/i.test(configuredKey)
    ? Buffer.from(configuredKey, "hex")
    : Buffer.from(configuredKey, "base64");
}

function getEncryptionKey(): Buffer {
  const key = getConfiguredEncryptionKey();
  if (!key) {
    throw new Error("AI_SECRETS_ENCRYPTION_KEY must be configured before saving secrets.");
  }
  if (key.length !== 32) {
    throw new Error("AI_SECRETS_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or base64.");
  }
  return key;
}

export function isSecretEncryptionReady(): boolean {
  return getConfiguredEncryptionKey()?.length === 32;
}

export function isEncryptedSecret(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(SECRET_PREFIX);
}

function encrypt(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SECRET_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function encryptSecret(value: string): string {
  if (!value || value === LOCAL_PROVIDER_SENTINEL || isEncryptedSecret(value)) return value;
  return encrypt(value);
}

export function encryptSensitiveValue(value: string): string {
  if (!value || isEncryptedSecret(value)) return value;
  return encrypt(value);
}

export function decryptSecret(value: string | null | undefined): string {
  if (!value || value === LOCAL_PROVIDER_SENTINEL) return value || "";
  if (!isEncryptedSecret(value)) {
    getEncryptionKey();
    return value;
  }
  const [, , ivEncoded, tagEncoded, ciphertextEncoded] = value.split(":");
  if (!ivEncoded || !tagEncoded || !ciphertextEncoded) {
    throw new Error("Stored AI secret has an invalid encrypted format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(ivEncoded, "base64url"));
  decipher.setAuthTag(Buffer.from(tagEncoded, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextEncoded, "base64url")),
    decipher.final()
  ]).toString("utf8");
}
