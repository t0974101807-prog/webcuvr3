import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import express from "express";
import { after, test } from "node:test";

const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-ai-provider-test-"));
process.chdir(isolatedRoot);
process.env.NODE_ENV = "test";
process.env.AI_ENABLED = "true";
process.env.GEMINI_API_KEY = "";
process.env.AI_SECRETS_ENCRYPTION_KEY = "b".repeat(64);
process.env.ADMIN_INITIAL_PASSWORD = randomBytes(32).toString("hex");
process.env.SQLITE_DATA_DIR = isolatedRoot;
process.env.SQLITE_DB_PATH = path.join(isolatedRoot, "lawfirm.db");

const [{ default: db }] = await Promise.all([
  import("../../db/database"),
]);

const insertProvider = db.prepare(`
  INSERT INTO ai_providers
    (name, provider_type, api_key, api_url, default_model, task_assignment, temperature, max_tokens, is_active, created_at)
  VALUES (?, ?, '', ?, ?, 'all', 0.2, 4096, 0, ?)
`);
insertProvider.run("Supported Gemini model", "gemini", "https://generativelanguage.googleapis.com", "gemini-3.8-flash", new Date().toISOString());
insertProvider.run("Legacy Gemini model", "gemini", "https://generativelanguage.googleapis.com", "gemini-3.0-flash", new Date().toISOString());
insertProvider.run("Supported OpenRouter model", "openrouter", "https://openrouter.ai/api/v1", "google/gemini-3.8-flash", new Date().toISOString());
insertProvider.run("Legacy OpenRouter model", "openrouter", "https://openrouter.ai/api/v1", "google/gemini-3.0-flash", new Date().toISOString());

const [{ default: aiRouter, normalizeModelName }, { AuthService }] = await Promise.all([
  import("./ai.routes"),
  import("../auth/auth.service"),
]);

db.prepare(`
  INSERT INTO users (username, password, name, role, account_type)
  VALUES (?, ?, ?, ?, 'INTERNAL')
`).run("ai-provider-admin", "unused", "AI Provider Admin", "admin");

const app = express();
app.use(express.json());
app.use("/api/ai", aiRouter);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

const user = db.prepare("SELECT id, username, role FROM users WHERE username = ?").get("ai-provider-admin") as {
  id: number;
  username: string;
  role: string;
};
const sessionId = `ai-provider-test-session-${user.id}`;
if (!AuthService.claimLoginSession(user.id, sessionId, Date.now() + 60 * 60 * 1000)) {
  throw new Error("Unable to create isolated AI provider test login session.");
}
const token = AuthService.generateJwtToken({
  id: user.id,
  username: user.username,
  name: user.username,
  role: user.role,
}, sessionId);
const authHeaders = { Authorization: `Bearer ${token}` };

test("AI startup preserves supported Gemini 3 models while migrating only known invalid legacy IDs", () => {
  const models = db.prepare(`
    SELECT name, default_model
    FROM ai_providers
    WHERE name IN (?, ?, ?, ?)
    ORDER BY name
  `).all(
    "Supported Gemini model",
    "Legacy Gemini model",
    "Supported OpenRouter model",
    "Legacy OpenRouter model",
  ) as Array<{ name: string; default_model: string }>;
  const modelByName = Object.fromEntries(models.map(provider => [provider.name, provider.default_model]));

  assert.equal(modelByName["Supported Gemini model"], "gemini-3.8-flash");
  assert.equal(modelByName["Legacy Gemini model"], "gemini-2.5-flash");
  assert.equal(modelByName["Supported OpenRouter model"], "google/gemini-3.8-flash");
  assert.equal(modelByName["Legacy OpenRouter model"], "google/gemini-2.5-flash");
});

test("AI request model normalization preserves catalog model IDs", () => {
  assert.equal(normalizeModelName("gemini-3.8-flash", "gemini"), "gemini-3.8-flash");
  assert.equal(normalizeModelName("gemini-3.5-custom", "gemini"), "gemini-3.5-custom");
  assert.equal(normalizeModelName("google/gemini-3.8-flash", "openrouter"), "google/gemini-3.8-flash");
  assert.equal(normalizeModelName("gemini-3.6-flash", "gemini"), "gemini-2.5-flash");
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  db.close();
  rmSync(isolatedRoot, { recursive: true, force: true });
});

test("Gemini model sync keeps API keys out of URLs and lists generation-capable models only", async () => {
  const headers = { ...authHeaders, "Content-Type": "application/json" };
  const apiKey = "gemini-model-sync-test-secret";
  const createResponse = await fetch(`${baseUrl}/api/ai/providers`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Gemini Model Sync Test",
      provider_type: "gemini",
      api_key: apiKey,
      api_url: "https://generativelanguage.googleapis.com",
      default_model: "gemini-3.8-flash",
      is_active: 0,
    }),
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201, JSON.stringify(created));

  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  let requestedApiKey: string | null = null;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(baseUrl)) return originalFetch(input, init);
    requestedUrl = url;
    requestedApiKey = new Headers(init?.headers).get("x-goog-api-key");
    return new Response(JSON.stringify({
      models: [
        {
          name: "models/gemini-3.8-flash",
          displayName: "Gemini 3.8 Flash",
          inputTokenLimit: 1000000,
          supportedGenerationMethods: ["generateContent"],
        },
        {
          name: "models/gemini-embedding-001",
          displayName: "Gemini Embedding",
          inputTokenLimit: 2048,
          supportedGenerationMethods: ["embedContent"],
        },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/models/sync`, {
      method: "POST",
      headers,
      body: JSON.stringify({ id: created.id, provider_type: "gemini" }),
    });
    const result = await response.json();

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.doesNotMatch(requestedUrl, /[?&]key=/);
    assert.equal(requestedApiKey, apiKey);
    assert.deepEqual(result.models.map((model: { id: string }) => model.id), ["gemini-3.8-flash"]);
    assert.doesNotMatch(JSON.stringify(result), new RegExp(apiKey));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("creating an AI provider persists its model and exposes it again without revealing the API key", async () => {
  const headers = { ...authHeaders, "Content-Type": "application/json" };
  const createResponse = await fetch(`${baseUrl}/api/ai/providers`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Persistent Test Provider",
      provider_type: "openai",
      api_key: "test-provider-secret",
      api_url: "https://api.openai.com/v1",
      default_model: "gpt-4.1-mini",
      task_assignment: "all",
      temperature: 0.2,
      max_tokens: 4096,
      is_active: 1
    })
  });
  const createResult = await createResponse.json();

  assert.equal(createResponse.status, 201, JSON.stringify(createResult));
  assert.equal(createResult.provider.default_model, "gpt-4.1-mini");
  assert.equal(createResult.provider.api_key, "");
  assert.equal(createResult.provider.api_key_configured, true);

  const providerId = Number(createResult.id);
  const updateResponse = await fetch(`${baseUrl}/api/ai/providers/${providerId}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      name: "Persistent Test Provider",
      provider_type: "openai",
      api_key: "",
      api_url: "https://api.openai.com/v1",
      default_model: "gpt-4.1",
      task_assignment: "all",
      temperature: 0.2,
      max_tokens: 4096,
      is_active: 1
    })
  });
  const updateResult = await updateResponse.json();
  assert.equal(updateResponse.status, 200, JSON.stringify(updateResult));
  assert.equal(updateResult.provider.default_model, "gpt-4.1");
  assert.equal(updateResult.provider.api_key, "");

  const listResponse = await fetch(`${baseUrl}/api/ai/providers`, { headers: authHeaders });
  const providers = await listResponse.json();
  assert.equal(listResponse.status, 200);
  const savedProvider = providers.find((provider: { id: number }) => provider.id === providerId);
  assert.ok(savedProvider);
  assert.equal(savedProvider.name, "Persistent Test Provider");
  assert.equal(savedProvider.default_model, "gpt-4.1");
  assert.equal(savedProvider.api_key, "");
  assert.equal(savedProvider.api_key_configured, true);
  const storedCredential = db.prepare("SELECT api_key FROM ai_providers WHERE id = ?").get(providerId) as { api_key?: string } | undefined;
  assert.notEqual(storedCredential?.api_key, "test-provider-secret");
});

test("records provider transport failures without exposing upstream or credential details", async () => {
  const headers = { ...authHeaders, "Content-Type": "application/json" };
  const createResponse = await fetch(`${baseUrl}/api/ai/providers`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Timeout Test Provider",
      provider_type: "custom",
      api_key: "test-route-secret",
      api_url: "https://timeout-provider.invalid/v1",
      default_model: "test-model",
      task_assignment: "all",
      temperature: 0.2,
      max_tokens: 64,
      is_active: 1
    })
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201, JSON.stringify(created));

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://timeout-provider.invalid/")) {
      throw new Error("request failed for test-route-secret");
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: created.id,
        provider_type: "custom",
        api_url: "https://timeout-provider.invalid/v1",
        default_model: "test-model"
      })
    });
    const result = await response.json();
    assert.equal(response.status, 502);
    assert.equal(result.success, false);

    const latestLog = db.prepare(
      "SELECT provider_name, model_used, status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
    ).get() as { provider_name: string; model_used: string; status: string; error_message: string } | undefined;
    assert.equal(latestLog?.provider_name, "custom");
    assert.equal(latestLog?.model_used, "test-model");
    assert.equal(latestLog?.status, "error");
    assert.equal(latestLog?.error_message, "provider_connection_failed");
    assert.doesNotMatch(result.message, /request failed/i);
    assert.doesNotMatch(latestLog?.error_message || "", /test-route-secret/);

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("https://timeout-provider.invalid/")) {
        const timeout = new Error("synthetic timeout");
        timeout.name = "TimeoutError";
        throw timeout;
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const timeoutResponse = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: created.id,
        provider_type: "custom",
        api_url: "https://timeout-provider.invalid/v1",
        default_model: "test-model",
      }),
    });
    const timeoutResult = await timeoutResponse.json();
    const timeoutLog = db.prepare(
      "SELECT status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
    ).get() as { status: string; error_message: string } | undefined;

    assert.equal(timeoutResponse.status, 504);
    assert.equal(timeoutResult.code, "provider_timeout");
    assert.equal(timeoutLog?.status, "error");
    assert.equal(timeoutLog?.error_message, "provider_timeout");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("allows provider smoke checks up to thirty seconds before timing out", async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  let configuredTimeout: number | undefined;
  AbortSignal.timeout = (milliseconds: number) => {
    configuredTimeout = milliseconds;
    return new AbortController().signal;
  };
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: "AI connection test successful." } }],
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })) as typeof fetch;

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        provider_type: "custom",
        api_key: "synthetic-provider-test-key",
        api_url: "https://synthetic-provider.invalid/v1",
        default_model: "synthetic-model",
      }),
    });

    assert.equal(response.status, 200);
    assert.equal(configuredTimeout, 30_000);
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});

test("sends the approved NVIDIA DeepSeek smoke payload without exposing its credential", async () => {
  const originalFetch = globalThis.fetch;
  const syntheticKey = "synthetic-nvidia-provider-key";
  let requestedUrl = "";
  let requestedAuthorization: string | null = null;
  let requestedBody: Record<string, unknown> | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    requestedAuthorization = new Headers(init?.headers).get("Authorization");
    requestedBody = JSON.parse(String(init?.body));
    const body = JSON.stringify({
      choices: [{ message: { content: [{ type: "text", text: "NVIDIA_DEEPSEEK_OK" }] }, finish_reason: "stop" }],
    });
    return new Response(new ReadableStream({
      start(controller) {
        setTimeout(() => {
          controller.enqueue(new TextEncoder().encode(body));
          controller.close();
        }, 60);
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        provider_type: "custom",
        api_key: syntheticKey,
        api_url: "https://integrate.api.nvidia.com/v1",
        default_model: "deepseek-ai/deepseek-v4.1-flash",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 200, JSON.stringify(result));
    assert.equal(requestedUrl, "https://integrate.api.nvidia.com/v1/chat/completions");
    assert.equal(requestedAuthorization, `Bearer ${syntheticKey}`);
    assert.deepEqual(requestedBody, {
      model: "deepseek-ai/deepseek-v4.1-flash",
      messages: [{ role: "user", content: "Reply with exactly: NVIDIA_DEEPSEEK_OK" }],
      max_tokens: 64,
      stream: false,
    });
    assert.equal(result.finish_reason, "stop");
    assert.ok(result.latency_ms >= 50, `Expected latency to include delayed response body, got ${result.latency_ms}ms.`);
    const runtimeResponse = await originalFetch(`${baseUrl}/api/ai/status`, { headers: authHeaders });
    const runtimeStatus = await runtimeResponse.json();
    assert.equal(runtimeStatus.lastRunStatus, "success");
    assert.equal(runtimeStatus.lastError, null);
    assert.doesNotMatch(JSON.stringify(result), new RegExp(syntheticKey));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("classifies provider HTTP failures without logging upstream bodies", async () => {
  const originalFetch = globalThis.fetch;
  const syntheticKey = "synthetic-upstream-error-secret";
  const upstreamSecret = "upstream response must not be exposed";

  try {
    const expectedCodes: Record<number, string> = {
      400: "provider_invalid_request",
      401: "provider_authentication_failed",
      403: "provider_access_denied",
      422: "provider_unprocessable_request",
      429: "provider_rate_limited",
      503: "provider_unavailable",
    };

    for (const [statusText, expectedCode] of Object.entries(expectedCodes)) {
      const upstreamStatus = Number(statusText);
      globalThis.fetch = (async () => new Response(JSON.stringify({ error: upstreamSecret }), {
        status: upstreamStatus,
        headers: {
          "Content-Type": "application/json",
          "x-request-id": "req-synthetic-429",
        },
      })) as typeof fetch;

      const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          provider_type: "custom",
          api_key: syntheticKey,
          api_url: "https://synthetic-provider.invalid/v1",
          default_model: "synthetic-model",
        }),
      });
      const result = await response.json();
      const latestLog = db.prepare(
        "SELECT status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
      ).get() as { status: string; error_message: string } | undefined;

      assert.equal(response.status, 502);
      assert.equal(result.success, false);
      assert.equal(result.code, expectedCode);
      assert.equal(result.provider_status, upstreamStatus);
      assert.equal(result.request_id, "req-synthetic-429");
      assert.doesNotMatch(JSON.stringify(result), new RegExp(syntheticKey));
      assert.doesNotMatch(JSON.stringify(result), new RegExp(upstreamSecret));
      assert.equal(latestLog?.status, "error");
      assert.match(latestLog?.error_message || "", new RegExp(expectedCode));
      assert.doesNotMatch(latestLog?.error_message || "", new RegExp(upstreamSecret));
      assert.doesNotMatch(latestLog?.error_message || "", new RegExp(syntheticKey));
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("classifies malformed, refused, filtered, and unexpected streaming completions", async () => {
  const originalFetch = globalThis.fetch;
  const cases: Array<{
    body: string;
    contentType: string;
    expectedCode: string;
  }> = [
    { body: "{broken", contentType: "application/json", expectedCode: "provider_invalid_json" },
    { body: JSON.stringify({ choices: [] }), contentType: "application/json", expectedCode: "provider_invalid_schema" },
    {
      body: JSON.stringify({ choices: [{ message: { refusal: "synthetic refusal" }, finish_reason: "stop" }] }),
      contentType: "application/json",
      expectedCode: "provider_refusal",
    },
    {
      body: JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "content_filter" }] }),
      contentType: "application/json",
      expectedCode: "provider_content_filtered",
    },
    {
      body: "data: [DONE]\n\n",
      contentType: "text/event-stream",
      expectedCode: "provider_stream_unexpected",
    },
  ];

  try {
    for (const testCase of cases) {
      globalThis.fetch = (async () => new Response(testCase.body, {
        status: 200,
        headers: { "Content-Type": testCase.contentType },
      })) as typeof fetch;

      const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          provider_type: "custom",
          api_key: "synthetic-parser-test-secret",
          api_url: "https://synthetic-provider.invalid/v1",
          default_model: "synthetic-model",
        }),
      });
      const result = await response.json();
      const latestLog = db.prepare(
        "SELECT status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
      ).get() as { status: string; error_message: string } | undefined;

      assert.equal(response.status, 502);
      assert.equal(result.code, testCase.expectedCode);
      assert.equal(latestLog?.status, "error");
      assert.match(latestLog?.error_message || "", new RegExp(testCase.expectedCode));
      assert.doesNotMatch(JSON.stringify(result), /synthetic refusal|synthetic-parser-test-secret/);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("records a successful HTTP response without model text as a provider failure", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: "" } }],
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })) as typeof fetch;

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        provider_type: "custom",
        api_key: "synthetic-empty-response-secret",
        api_url: "https://synthetic-provider.invalid/v1",
        default_model: "synthetic-model",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 502);
    assert.equal(result.success, false);

    const latestLog = db.prepare(
      "SELECT provider_name, model_used, status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
    ).get() as { provider_name: string; model_used: string; status: string; error_message: string } | undefined;
    assert.equal(latestLog?.provider_name, "custom");
    assert.equal(latestLog?.model_used, "synthetic-model");
    assert.equal(latestLog?.status, "error");
    assert.equal(latestLog?.error_message, "provider_empty_content");
    assert.doesNotMatch(latestLog?.error_message || "", /synthetic-empty-response-secret/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("records an OpenRouter response without model text as a provider failure", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: "" } }],
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  })) as typeof fetch;

  try {
    const response = await originalFetch(`${baseUrl}/api/ai/providers/test`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        provider_type: "openrouter",
        api_key: "synthetic-openrouter-test-secret",
        default_model: "synthetic-model",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 502);
    assert.equal(result.success, false);

    const latestLog = db.prepare(
      "SELECT provider_name, model_used, status, error_message FROM ai_logs ORDER BY id DESC LIMIT 1"
    ).get() as { provider_name: string; model_used: string; status: string; error_message: string } | undefined;
    assert.equal(latestLog?.provider_name, "OpenRouter");
    assert.equal(latestLog?.model_used, "synthetic-model");
    assert.equal(latestLog?.status, "error");
    assert.equal(latestLog?.error_message, "provider_empty_content");
    assert.doesNotMatch(latestLog?.error_message || "", /synthetic-openrouter-test-secret/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
