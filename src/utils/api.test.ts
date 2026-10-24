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
