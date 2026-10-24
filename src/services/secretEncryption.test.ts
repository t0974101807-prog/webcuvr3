import assert from "node:assert/strict";
import { test } from "node:test";

process.env.AI_SECRETS_ENCRYPTION_KEY = "4f".repeat(32);
const { decryptSecret, encryptSecret, isEncryptedSecret } = await import("./secretEncryption");

test("encrypts secrets with a versioned authenticated envelope and round trips", () => {
  const secret = "provider-api-key-never-store-this-plaintext";
  const encrypted = encryptSecret(secret);

  assert.notEqual(encrypted, secret);
  assert.ok(isEncryptedSecret(encrypted));
  assert.ok(!encrypted.includes(secret));
  assert.equal(decryptSecret(encrypted), secret);
});

test("rejects ciphertext tampering", () => {
  const encrypted = encryptSecret("another-secret-value");
  const pieces = encrypted.split(":");
  pieces[pieces.length - 1] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptSecret(pieces.join(":")));
});

test("keeps the local provider sentinel out of secret encryption", () => {
  assert.equal(encryptSecret("LOCAL_GATEWAY"), "LOCAL_GATEWAY");
  assert.equal(decryptSecret("LOCAL_GATEWAY"), "LOCAL_GATEWAY");
});
