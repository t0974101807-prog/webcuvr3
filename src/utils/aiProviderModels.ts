export const AI_PROVIDER_DEFAULTS = {
  gemini: {
    apiUrl: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.5-flash"
  },
  openai: {
    apiUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o"
  },
  claude: {
    apiUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-sonnet-20241022"
  },
  deepseek: {
    apiUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat"
  },
  openrouter: {
    apiUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash"
  },
  ollama: {
    apiUrl: "http://localhost:11434/v1",
    defaultModel: "qwen2.5-coder:7b"
  },
  custom: {
    apiUrl: "",
    defaultModel: ""
  }
} as const;

export type ConfigurableAiProviderType = keyof typeof AI_PROVIDER_DEFAULTS;

const MODEL_OPTIONS: Record<ConfigurableAiProviderType, string[]> = {
  gemini: [
    "gemini-3.8-flash",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
    "gemini-1.5-pro"
  ],
  openai: [
    "gpt-4.1",
    "gpt-4.1-mini",
    "gpt-4.1-nano",
    "gpt-4o",
    "gpt-4o-mini",
    "o3",
    "o3-mini",
    "o4-mini"
  ],
  claude: [
    "claude-sonnet-4-20250514",
    "claude-3-7-sonnet-20250219",
    "claude-3-5-sonnet-20241022",
    "claude-3-5-haiku-20241022",
    "claude-3-opus-20240229"
  ],
  deepseek: [
    "deepseek-chat",
    "deepseek-reasoner"
  ],
  openrouter: [
    "google/gemini-3.8-flash",
    "google/gemini-2.5-flash",
    "google/gemini-2.5-pro",
    "openai/gpt-4o",
    "anthropic/claude-sonnet-4",
    "deepseek/deepseek-chat-v3-0324",
    "deepseek/deepseek-r1"
  ],
  ollama: [
    "qwen2.5-coder:7b",
    "qwen2.5-coder:3b",
    "qwen2.5:14b",
    "llama3.3:70b",
    "deepseek-r1:14b",
    "mistral-nemo:12b"
  ],
  custom: []
};

export function isConfigurableAiProviderType(value: string): value is ConfigurableAiProviderType {
  return Object.prototype.hasOwnProperty.call(AI_PROVIDER_DEFAULTS, value);
}

export function getAiProviderDefaults(providerType: string) {
  return AI_PROVIDER_DEFAULTS[isConfigurableAiProviderType(providerType) ? providerType : "custom"];
}

export function getAiProviderModelOptions(providerType: string) {
  return MODEL_OPTIONS[isConfigurableAiProviderType(providerType) ? providerType : "custom"];
}
