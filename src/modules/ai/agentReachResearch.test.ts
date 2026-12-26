import assert from "node:assert/strict";
import { test } from "node:test";

process.env.AGENT_REACH_API_URL = "https://agent-reach.test";
process.env.AGENT_REACH_API_KEY = "test-agent-reach-key";
process.env.AGENT_REACH_MAX_CHARGE_MICRO_USD = "20000";

const { searchAgentReach } = await import("./agentReachResearch");

test("searchAgentReach normalizes public search results", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String((init?.body as string) || "{}"));
    assert.equal(body.query, "Luật tranh chấp hợp đồng");
    assert.equal(body.wait_seconds, 20);
    assert.equal(body.max_charge_micro_usd, 20000);
    assert.equal(typeof body.idempotency_key, "string");
    return new Response(JSON.stringify({
      status: "ok",
      results: [
        { title: "Căn cứ pháp luật", url: "https://example.test/law", snippet: "Nội dung trích dẫn" },
        { name: "Không có URL", snippet: "Bỏ qua" },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  try {
    const sources = await searchAgentReach("Luật tranh chấp hợp đồng", 5);
    assert.deepEqual(sources, [{
      title: "Căn cứ pháp luật",
      url: "https://example.test/law",
      excerpt: "Nội dung trích dẫn",
      sourceType: "external_research",
    }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("searchAgentReach returns no sources for upstream HTTP errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    error: { code: "insufficient_balance", message: "No balance" },
  }), { status: 402, headers: { "Content-Type": "application/json" } })) as typeof fetch;

  try {
    assert.deepEqual(await searchAgentReach("Thủ tục tố tụng"), []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
