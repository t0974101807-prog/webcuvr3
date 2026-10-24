import assert from "node:assert/strict";
import { test } from "node:test";
import { hashDeviceApiKey, verifyDeviceApiKey } from "./deviceApiKey";

test("hashes device API keys and verifies without exposing the original", () => {
  const rawKey = "device-secret-with-at-least-32-characters";
  const storedKey = hashDeviceApiKey(rawKey);

  assert.notEqual(storedKey, rawKey);
  assert.equal(verifyDeviceApiKey(rawKey, storedKey).valid, true);
  assert.equal(verifyDeviceApiKey("wrong-device-secret", storedKey).valid, false);
  assert.equal(verifyDeviceApiKey(rawKey, storedKey).needsUpgrade, false);
});

test("accepts legacy plaintext keys once so callers can migrate them", () => {
  const result = verifyDeviceApiKey("legacy-device-key", "legacy-device-key");

  assert.deepEqual(result, { valid: true, needsUpgrade: true });
});