import assert from "node:assert/strict";
import { test } from "node:test";
import { getAiProviderDefaults, getAiProviderModelOptions, isAiProviderReady } from "./aiProviderModels";

test("provider defaults prefill a compatible endpoint and model", () => {
  assert.deepEqual(getAiProviderDefaults("openai"), {
    apiUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o"
  });
  assert.equal(getAiProviderDefaults("ollama").defaultModel, "qwen2.5-coder:7b");
  assert.deepEqual(getAiProviderDefaults("gpt4all"), {
    apiUrl: "http://localhost:4891/v1",
    defaultModel: "gpt4all"
  });
});

test("provider model suggestions include useful options and preserve custom model IDs", () => {
  const geminiModels = getAiProviderModelOptions("gemini");
  assert.ok(geminiModels.length >= 5);
  assert.ok(geminiModels.includes("gemini-3.8-flash"));
  assert.ok(geminiModels.includes("gemini-2.5-flash"));
  assert.ok(getAiProviderModelOptions("openrouter").includes("google/gemini-3.8-flash"));
  assert.ok(getAiProviderModelOptions("openai").includes("gpt-4o-mini"));
  assert.ok(getAiProviderModelOptions("claude").includes("claude-3-5-sonnet-20241022"));
  assert.deepEqual(getAiProviderModelOptions("gpt4all"), []);
  assert.deepEqual(getAiProviderModelOptions("custom"), []);
});

test("keyless local providers are selectable only when active", () => {
  assert.equal(isAiProviderReady({ provider_type: "gpt4all", is_active: 1 }), true);
  assert.equal(isAiProviderReady({ provider_type: "ollama", is_active: 1 }), true);
  assert.equal(isAiProviderReady({ provider_type: "gpt4all", is_active: 0 }), false);
  assert.equal(isAiProviderReady({ provider_type: "custom", is_active: 1 }), false);
  assert.equal(isAiProviderReady({ provider_type: "openai", is_active: 1, api_key_configured: true }), true);
});
