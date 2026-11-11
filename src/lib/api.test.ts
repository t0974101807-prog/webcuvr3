import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "./api";

test("API requests include the browser session cookie when no bearer token is stored", async () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let credentials: RequestCredentials | undefined;

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
  globalThis.fetch = async (_input, init) => {
    credentials = init?.credentials;
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    const response = await api.req("/api/system/qa-evaluations", "GET");
    assert.deepEqual(response, { success: true });
    assert.equal(credentials, "include");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  }
});
