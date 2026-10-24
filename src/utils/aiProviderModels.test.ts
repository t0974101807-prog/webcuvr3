import assert from "node:assert/strict";
import { test } from "node:test";
import { getAiProviderDefaults, getAiProviderModelOptions } from "./aiProviderModels";

test("provider defaults prefill a compatible endpoint and model", () => {
  assert.deepEqual(getAiProviderDefaults("openai"), {
    apiUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o"
  });
  assert.equal(getAiProviderDefaults("ollama").defaultModel, "qwen2.5-coder:32b");
});

test("provider model suggestions include useful options and preserve custom model IDs", () => {
  const geminiModels = getAiProviderModelOptions("gemini");
  assert.ok(geminiModels.length >= 5);
  assert.ok(geminiModels.includes("gemini-3.8-flash"));
  assert.ok(geminiModels.includes("gemini-2.5-flash"));
  assert.ok(getAiProviderModelOptions("openrouter").includes("google/gemini-3.8-flash"));
  assert.ok(getAiProviderModelOptions("openai").includes("gpt-4o-mini"));
  assert.ok(getAiProviderModelOptions("claude").includes("claude-3-5-sonnet-20241022"));
  assert.deepEqual(getAiProviderModelOptions("custom"), []);
});
