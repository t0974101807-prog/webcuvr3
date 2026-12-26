import assert from "node:assert/strict";
import { test } from "node:test";
import { turnstileHostnameAllowlist, validateCloudflareTurnstile } from "./cloudflareTurnstile";

function siteverifyResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("Turnstile sends token and optional IP to Siteverify and checks action/hostname", async () => {
  let requestUrl = "";
  let requestBody = "";
  const valid = await validateCloudflareTurnstile("synthetic-token", {
    secret: "synthetic-secret",
    remoteIp: "203.0.113.10",
    expectedAction: "contact",
    expectedHostnames: ["legalos.vn"],
  }, async (input, init) => {
    requestUrl = String(input);
    requestBody = String(init?.body);
    return siteverifyResponse({ success: true, action: "contact", hostname: "legalos.vn" });
  });

  assert.equal(valid, true);
  assert.equal(requestUrl, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.match(requestBody, /response=synthetic-token/);
  assert.match(requestBody, /secret=synthetic-secret/);
  assert.match(requestBody, /remoteip=203.0.113.10/);
});

test("Turnstile rejects invalid, expired, wrong-action, and wrong-host tokens", async () => {
  const options = { secret: "synthetic-secret", expectedAction: "contact", expectedHostnames: ["legalos.vn"] };
  assert.equal(await validateCloudflareTurnstile("", options), false);
  assert.equal(await validateCloudflareTurnstile("x".repeat(2049), options), false);
  assert.equal(await validateCloudflareTurnstile("token", options, async () => siteverifyResponse({ success: false })), false);
  assert.equal(await validateCloudflareTurnstile("token", options, async () => siteverifyResponse({ success: true, action: "login", hostname: "legalos.vn" })), false);
  assert.equal(await validateCloudflareTurnstile("token", options, async () => siteverifyResponse({ success: true, action: "contact", hostname: "evil.example" })), false);
  assert.equal(await validateCloudflareTurnstile("token", options, async () => siteverifyResponse({ success: true, action: "contact", hostname: "legalos.vn" }, 503)), false);
});

test("Turnstile hostname allowlist normalizes comma-separated domains", () => {
  assert.deepEqual(turnstileHostnameAllowlist(" LegalOS.vn, www.legalos.vn ,, "), ["legalos.vn", "www.legalos.vn"]);
});