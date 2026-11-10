import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.HERMES_API_URL = "http://hermes.test/v1";
process.env.HERMES_API_KEY = "hermes-test-key";
process.env.HERMES_MODEL = "gpt-4o-mini";
process.env.HERMES_PROVIDER = "openai";

const { askHermesAgent, getHermesRuntimeStatus } = await import("./hermes.service");
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("Hermes runtime is safe only when every API toolset is disabled", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify([
    { name: "core", enabled: true, tools: ["terminal"] },
  ]), { status: 200, headers: { "Content-Type": "application/json" } });

  assert.deepEqual(await getHermesRuntimeStatus(), {
    configured: true,
    available: true,
    safe: false,
    enabledToolCount: 1,
  });
});

test("Hermes runtime accepts an explicitly empty tool surface", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify([
    { name: "core", enabled: false, tools: [] },
    { name: "web", enabled: false, tools: ["web_search"] },
  ]), { status: 200, headers: { "Content-Type": "application/json" } });

  assert.deepEqual(await getHermesRuntimeStatus(), {
    configured: true,
    available: true,
    safe: true,
    enabledToolCount: 0,
  });
});

test("Hermes request uses the server-side key and configured agent route", async () => {
  let requestUrl = "";
  let requestHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Đã tổng hợp hồ sơ." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const response = await askHermesAgent([
    { role: "system", content: "system prompt" },
    { role: "user", content: "Tóm tắt hồ sơ" },
  ]);

  assert.equal(response, "Đã tổng hợp hồ sơ.");
  assert.equal(requestUrl, "http://hermes.test/v1/chat/completions");
  assert.equal(requestHeaders?.get("authorization"), "Bearer hermes-test-key");
  assert.equal(requestBody?.provider, "openai");
  assert.equal(requestBody?.model, "gpt-4o-mini");
  assert.equal(requestBody?.stream, false);
});

test("Hermes request rejects an empty completion", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: "  " } }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  await assert.rejects(askHermesAgent([
    { role: "user", content: "hello" },
  ]), /empty response/i);
});
