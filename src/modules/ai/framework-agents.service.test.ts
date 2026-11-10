import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.AGENT_RUNTIME_API_URL = "http://agent-runtime.test";
process.env.AGENT_RUNTIME_API_KEY = "a".repeat(64);

const { askFrameworkAgent, getFrameworkAgentRuntimeStatus } = await import("./framework-agents.service");
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("framework runtime status requires the locked no-tools capability surface", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: "ok",
    frameworks: ["langgraph", "autogen", "crewai", "smolagents"],
    toolsEnabled: true,
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  assert.deepEqual(await getFrameworkAgentRuntimeStatus(), {
    configured: true,
    available: true,
    safe: false,
    agents: ["langgraph", "autogen", "crewai", "smolagents"],
  });
});

test("framework runtime requests use server-side authentication and the selected adapter", async () => {
  let requestUrl = "";
  let requestHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ text: "Bản nháp cần luật sư rà soát." }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const result = await askFrameworkAgent({
    agentId: "langgraph",
    systemPrompt: "Không thực hiện thao tác ghi.",
    prompt: "Tóm tắt dữ kiện hồ sơ.",
  });

  assert.equal(result, "Bản nháp cần luật sư rà soát.");
  assert.equal(requestUrl, "http://agent-runtime.test/v1/run");
  assert.equal(requestHeaders?.get("x-agent-runtime-key"), "a".repeat(64));
  assert.equal(requestBody?.agent_id, "langgraph");
  assert.equal(requestBody?.prompt, "Tóm tắt dữ kiện hồ sơ.");
});

test("framework runtime rejects an empty completion", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ text: " " }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

  await assert.rejects(askFrameworkAgent({
    agentId: "crewai",
    systemPrompt: "system",
    prompt: "request",
  }), /empty response/i);
});
