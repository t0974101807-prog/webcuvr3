import { getAiProviderDefaults, type ConfigurableAiProviderType } from "../../utils/aiProviderModels";

const ENVIRONMENT_PROVIDERS: Array<{
  environmentVariable: string;
  name: string;
  providerType: ConfigurableAiProviderType;
}> = [
  { environmentVariable: "OPENAI_API_KEY", name: "OpenAI (Environment)", providerType: "openai" },
  { environmentVariable: "ANTHROPIC_API_KEY", name: "Anthropic (Environment)", providerType: "claude" },
  { environmentVariable: "DEEPSEEK_API_KEY", name: "DeepSeek (Environment)", providerType: "deepseek" },
  { environmentVariable: "OPENROUTER_API_KEY", name: "OpenRouter (Environment)", providerType: "openrouter" },
  { environmentVariable: "GEMINI_API_KEY", name: "Default Gemini", providerType: "gemini" },
];

const PLACEHOLDER_KEYS = new Set(["dummy", "your_api_key_here", "my_gemini_api_key"]);

export function getEnvironmentAiProviders(environment: NodeJS.ProcessEnv = process.env) {
  return ENVIRONMENT_PROVIDERS.flatMap((definition, index) => {
    const apiKey = String(environment[definition.environmentVariable] || "").trim();
    if (!apiKey || PLACEHOLDER_KEYS.has(apiKey.toLowerCase())) return [];

    const defaults = getAiProviderDefaults(definition.providerType);
    return [{
      id: 1000 + index,
      name: definition.name,
      provider_type: definition.providerType,
      api_key: apiKey,
      api_url: defaults.apiUrl,
      default_model: defaults.defaultModel,
      temperature: 0.2,
      max_tokens: 4096,
      is_active: 1,
      task_assignment: "all",
    }];
  });
}

export function getEnvironmentAiProviderCount(environment: NodeJS.ProcessEnv = process.env) {
  return getEnvironmentAiProviders(environment).length;
}
