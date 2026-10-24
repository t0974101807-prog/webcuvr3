import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { generateOneTimePassword, requireInitialAdminPassword } from "./initialCredentials";

test("requires an explicit high-entropy admin bootstrap password", () => {
  assert.throws(() => requireInitialAdminPassword(undefined), /ADMIN_INITIAL_PASSWORD/);
  assert.throws(() => requireInitialAdminPassword("weak"), /64-character hexadecimal/);
  assert.throws(() => requireInitialAdminPassword("a".repeat(64)), /sufficiently random/);
  assert.throws(() => requireInitialAdminPassword("0123456789abcdef".repeat(4)), /sufficiently random/);
});

test("accepts a configured admin bootstrap password without changing it", () => {
  const password = randomBytes(32).toString("hex");
  assert.equal(requireInitialAdminPassword(password), password);
});

test("generates distinct high-entropy one-time passwords", () => {
  const firstPassword = generateOneTimePassword();
  const secondPassword = generateOneTimePassword();

  assert.match(firstPassword, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(firstPassword, secondPassword);
});
