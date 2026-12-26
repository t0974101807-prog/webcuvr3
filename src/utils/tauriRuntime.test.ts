import assert from "node:assert/strict";
import { test } from "node:test";
import { isCapacitorApp } from "./tauriRuntime";

function withWindow(value: unknown, run: () => void): void {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value });
  try {
    run();
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
}

test("does not mistake the Capacitor web runtime for a native app", () => {
  withWindow({
    location: { protocol: "http:", hostname: "localhost" },
    Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" },
  }, () => assert.equal(isCapacitorApp(), false));
});

test("recognizes native Capacitor platforms", () => {
  withWindow({
    location: { protocol: "http:", hostname: "localhost" },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
  }, () => assert.equal(isCapacitorApp(), true));
});

test("recognizes the capacitor URL scheme without a global runtime", () => {
  withWindow({ location: { protocol: "capacitor:", hostname: "localhost" } }, () => {
    assert.equal(isCapacitorApp(), true);
  });
});
