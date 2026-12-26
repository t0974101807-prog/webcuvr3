import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fetchApi, resolveApiUrl } from "./api";

const originalFetch = globalThis.fetch;
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

after(() => {
  globalThis.fetch = originalFetch;
  if (originalLocalStorage) {
    Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
});

test("API paths resolve against alternate loopback origins without overriding their ports", () => {
  for (const origin of [
    "http://localhost:3000",
    "http://localhost:4319",
    "http://127.0.0.1:4319",
    "http://[::1]:4319",
    "http://test.localhost:4319",
  ]) {
    assert.equal(
      new URL(resolveApiUrl("/api/login"), origin).origin,
      origin,
      origin
    );
    assert.equal(new URL(resolveApiUrl("/api/login"), origin).pathname, "/api/login");
  }
});

test("API requests remain same-origin unless an API base is configured", () => {
  assert.equal(resolveApiUrl("/api/login"), "/api/login");
});

test("configured API base takes precedence and production keeps same-origin requests", () => {
  assert.equal(
    resolveApiUrl("/api/login", "http://localhost:3000"),
    "http://localhost:3000/api/login"
  );
  assert.equal(
    resolveApiUrl("/api/secure-files/private-123e4567-e89b-12d3-a456-426614174000.png?token=abc.def", "http://localhost:3000"),
    "http://localhost:3000/api/secure-files/private-123e4567-e89b-12d3-a456-426614174000.png?token=abc.def"
  );
  assert.equal(
    resolveApiUrl("/api/login"),
    "/api/login"
  );
});

test("an expired API session clears cached identity and notifies the app", async () => {
  const values = new Map([
    ["token", "expired-token"],
    ["current_user", JSON.stringify({ id: 7, name: "Cached user" })],
  ]);
  const dispatchedEvents: Event[] = [];

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: (event: Event) => dispatchedEvents.push(event) },
  });
  globalThis.fetch = async () => new Response(
    JSON.stringify({ success: false, error: "Phiên đăng nhập đã hết hạn hoặc bị thu hồi" }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );

  const response = await fetchApi("/api/trash/records");

  assert.equal(response.status, 401);
  assert.equal(values.has("token"), false);
  assert.equal(values.has("current_user"), false);
  assert.equal(dispatchedEvents[0]?.type, "legalos:auth-session-expired");
});

test("a protected API 401 with a route-specific message clears cached identity", async () => {
  const values = new Map([
    ["token", "expired-token"],
    ["current_user", JSON.stringify({ id: 7, name: "Cached user" })],
  ]);
  const dispatchedEvents: Event[] = [];

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: (event: Event) => dispatchedEvents.push(event) },
  });
  globalThis.fetch = async () => new Response(
    JSON.stringify({ error: "Unauthorized" }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );

  const response = await fetchApi("/api/contact/channels");

  assert.equal(response.status, 401);
  assert.equal(values.has("token"), false);
  assert.equal(values.has("current_user"), false);
  assert.equal(dispatchedEvents[0]?.type, "legalos:auth-session-expired");
});

test("a rejected login does not clear an existing session", async () => {
  const values = new Map([
    ["token", "valid-token"],
    ["current_user", JSON.stringify({ id: 7, name: "Current user" })],
  ]);
  const dispatchedEvents: Event[] = [];

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: (event: Event) => dispatchedEvents.push(event) },
  });
  globalThis.fetch = async () => new Response(
    JSON.stringify({ success: false, message: "Tên đăng nhập hoặc mật khẩu không đúng" }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );

  const response = await fetchApi("/api/login", { method: "POST" });

  assert.equal(response.status, 401);
  assert.equal(values.get("token"), "valid-token");
  assert.equal(values.has("current_user"), true);
  assert.equal(dispatchedEvents.length, 0);
});

test("a failed device verification does not clear an existing session", async () => {
  const values = new Map([
    ["token", "valid-token"],
    ["current_user", JSON.stringify({ id: 7, name: "Current user" })],
  ]);
  const dispatchedEvents: Event[] = [];

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: (event: Event) => dispatchedEvents.push(event) },
  });
  globalThis.fetch = async () => new Response(
    JSON.stringify({ success: false, message: "Yêu cầu xác minh không hợp lệ hoặc đã hết hạn." }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );

  const response = await fetchApi("/api/auth/verify-device", { method: "POST" });

  assert.equal(response.status, 401);
  assert.equal(values.get("token"), "valid-token");
  assert.equal(values.has("current_user"), true);
  assert.equal(dispatchedEvents.length, 0);
});

test("fetchApi preserves an explicit credentials policy", async () => {
  let credentials: RequestCredentials | undefined;
  globalThis.fetch = async (_input, init) => {
    credentials = init?.credentials;
    return new Response("{}", { status: 200 });
  };

  await fetchApi("/api/test", { credentials: "omit" });

  assert.equal(credentials, "omit");
});

test("auth status requests without a bearer token still use the session cookie", async () => {
  const values = new Map<string, string>();
  let credentials: RequestCredentials | undefined;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
    },
  });

  globalThis.fetch = async (_input, init) => {
    credentials = init?.credentials;
    return new Response(JSON.stringify({ success: true, user: { id: 7 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const response = await fetchApi("/api/auth/me");

  assert.equal(credentials, "include");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, user: { id: 7 } });
});

test("native mobile requests fail explicitly when no API origin is configured", async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { Capacitor: { isNativePlatform: () => true } },
  });

  const response = await fetchApi("/api/auth/me");

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /ứng dụng mobile/);
});
