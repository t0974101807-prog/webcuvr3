import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMobileApiBaseUrl } from "./validate-mobile-api-config.mjs";

test("accepts a public HTTPS API origin", () => {
  assert.equal(validateMobileApiBaseUrl("https://api.example.vn"), "https://api.example.vn");
});

test("rejects missing and insecure API origins", () => {
  for (const value of ["", "http://api.example.vn", "http://localhost:3000", "https://127.0.0.1"]) {
    assert.throws(() => validateMobileApiBaseUrl(value), /Mobile/);
  }
});

test("rejects API URLs containing paths, credentials, queries, or fragments", () => {
  for (const value of [
    "https://user:password@api.example.vn",
    "https://api.example.vn/v1",
    "https://api.example.vn?key=value",
    "https://api.example.vn#api",
  ]) {
    assert.throws(() => validateMobileApiBaseUrl(value), /Mobile/);
  }
});
