import assert from "node:assert/strict";
import { test } from "node:test";
import { config } from "./env";
import { isAllowedCorsOrigin } from "./cors";

test("allows only the approved native webview origins", () => {
  const nativeOrigins = [
    "https://tauri.localhost",
    "tauri://localhost",
    "https://localhost",
    "capacitor://localhost"
  ];

  for (const origin of nativeOrigins) {
    assert.ok(config.CORS_ORIGINS.includes(origin), `Expected CORS allowlist to include ${origin}`);
  }
});

test("allows the isolated Vite native-development origin", () => {
  assert.ok(config.CORS_ORIGINS.includes("http://localhost:5173"));
});

test("allows localhost browser origins on any development port", () => {
  for (const origin of [
    "http://localhost:4319",
    "http://127.0.0.1:4319",
    "http://[::1]:4319",
    "http://test.localhost:4319",
    "https://localhost:4319",
    "https://127.0.0.1:4319",
  ]) {
    assert.equal(isAllowedCorsOrigin(origin, config.CORS_ORIGINS, true), true, origin);
  }
});

test("does not allow arbitrary hosts or dynamic localhost origins in production", () => {
  assert.equal(isAllowedCorsOrigin("http://example.com:4319", config.CORS_ORIGINS, true), false);
  assert.equal(isAllowedCorsOrigin("http://localhost.evil.example:4319", config.CORS_ORIGINS, true), false);
  assert.equal(isAllowedCorsOrigin("http://localhost:4319/path", config.CORS_ORIGINS, true), false);
  assert.equal(isAllowedCorsOrigin("http://localhost:4319", config.CORS_ORIGINS, false), false);
});

test("continues to allow explicitly configured production origins", () => {
  const productionOrigins = ["https://lawfirm.example"];
  assert.equal(isAllowedCorsOrigin("https://lawfirm.example", productionOrigins, false), true);
  assert.equal(isAllowedCorsOrigin("https://other.example", productionOrigins, false), false);
});
