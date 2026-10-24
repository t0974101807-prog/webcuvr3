import { createHash, timingSafeEqual } from "node:crypto";

const HASH_PREFIX = "sha256:";

export function hashDeviceApiKey(value: string): string {
  return `${HASH_PREFIX}${createHash("sha256").update(value).digest("hex")}`;
}

function equalSecret(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

export function verifyDeviceApiKey(candidate: string, stored: string): { valid: boolean; needsUpgrade: boolean } {
  if (stored.startsWith(HASH_PREFIX)) {
    return {
      valid: equalSecret(hashDeviceApiKey(candidate).slice(HASH_PREFIX.length), stored.slice(HASH_PREFIX.length)),
      needsUpgrade: false,
    };
  }

  const valid = equalSecret(candidate, stored);
  return { valid, needsUpgrade: valid };
}