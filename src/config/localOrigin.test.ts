import assert from "node:assert/strict";
import test from "node:test";
import { getLocalOriginRedirect } from "./localOrigin";

test("redirects IPv4 loopback on any configured application port to localhost", () => {
  assert.equal(
    getLocalOriginRedirect("127.0.0.1:3000", "/api/auth/login?from=local", [3000, 3001, 5173]),
    "http://localhost:3000/api/auth/login?from=local",
  );
  assert.equal(
    getLocalOriginRedirect("127.0.0.1:5173", "/api/auth/me", [3000, 3001, 5173]),
    "http://localhost:5173/api/auth/me",
  );
});

test("keeps the canonical local origin on HTTPS when TLS is enabled", () => {
  assert.equal(
    getLocalOriginRedirect("127.0.0.1:4319", "/erp", [3000, 4319], "https"),
    "https://localhost:4319/erp",
  );
});

test("redirects IPv6 loopback to localhost on an allowed port", () => {
  assert.equal(
    getLocalOriginRedirect("[::1]:3001", "/", [3000, 3001], "https"),
    "https://localhost:3001/",
  );
});

test("does not redirect the canonical host or unrelated hosts", () => {
  assert.equal(getLocalOriginRedirect("localhost:3000", "/", [3000]), null);
  assert.equal(getLocalOriginRedirect("192.168.1.20:3000", "/", [3000]), null);
  assert.equal(getLocalOriginRedirect("127.0.0.1:3002", "/", [3000, 3001]), null);
  assert.equal(getLocalOriginRedirect("127.0.0.1:3000.evil", "/", [3000]), null);
  assert.equal(getLocalOriginRedirect(undefined, "/", [3000]), null);
});
