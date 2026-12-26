import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchApi } from "./api";

test("does not warn when an API request is intentionally aborted", async () => {
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async () => {
    throw new DOMException("The operation was aborted.", "AbortError");
  };
  console.warn = (...args: unknown[]) => warnings.push(args);

  try {
    const response = await fetchApi("/api/system/lan-topology", { signal: controller.signal });

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {});
    assert.equal(warnings.some(([message]) => String(message).startsWith("[API] Native fetch failed")), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  }
});

test("reports an unavailable licensing endpoint instead of a generic fallback", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("<!doctype html><html>Not found</html>", {
    status: 404,
    headers: { "Content-Type": "text/html" },
  });

  try {
    const response = await fetchApi("/api/licensing/status");
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      success: false,
      error: "API cấp phép chưa được triển khai tại máy chủ này (HTTP 404).",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("requires a configured API origin for Tauri API requests", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { protocol: "tauri:", hostname: "localhost" } },
  });

  try {
    const response = await fetchApi("/api/licensing/status");
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /VITE_API_BASE_URL/);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
});

test("uses relative API requests in a browser with the Capacitor web runtime", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { protocol: "http:", hostname: "localhost" },
      Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" },
    },
  });
  globalThis.fetch = async (input) => {
    requestedUrls.push(String(input));
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const response = await fetchApi("/api/login");
    assert.equal(response.status, 200);
    assert.match(requestedUrls[0], /^\/api\/login\?_cb=/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
});
