import assert from "node:assert/strict";
import test from "node:test";
import { getLocalOriginRedirect } from "./localOrigin";

test("redirects the loopback IP to the canonical localhost origin", () => {
  assert.equal(
    getLocalOriginRedirect("127.0.0.1:3000", "/api/auth/login?from=local", 3000),
    "http://localhost:3000/api/auth/login?from=local",
  );
});

test("does not redirect the canonical host or unrelated hosts", () => {
  assert.equal(getLocalOriginRedirect("localhost:3000", "/", 3000), null);
  assert.equal(getLocalOriginRedirect("192.168.1.20:3000", "/", 3000), null);
  assert.equal(getLocalOriginRedirect("127.0.0.1:3001", "/", 3000), null);
  assert.equal(getLocalOriginRedirect(undefined, "/", 3000), null);
});
