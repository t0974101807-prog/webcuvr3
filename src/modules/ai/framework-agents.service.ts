import { config } from "../../config/env";
import { FRAMEWORK_AGENT_IDS, type FrameworkAgentId } from "./frameworkAgentTypes";

export { FRAMEWORK_AGENT_IDS, type FrameworkAgentId } from "./frameworkAgentTypes";

export type FrameworkAgentRuntimeStatus = {
  configured: boolean;
  available: boolean;
  safe: boolean;
  agents: FrameworkAgentId[];
  error?: string;
};

const REQUEST_TIMEOUT_MS = 90_000;

function isConfigured() {
  return Boolean(config.AGENT_RUNTIME_API_URL && config.AGENT_RUNTIME_API_KEY.length >= 32);
}

async function requestAgentRuntime(path: string, init?: RequestInit) {
  if (!isConfigured()) {
    throw new Error("Framework agent runtime is not configured securely.");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${config.AGENT_RUNTIME_API_URL}/${path.replace(/^\/+/, "")}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "X-Agent-Runtime-Key": config.AGENT_RUNTIME_API_KEY,
        ...(init?.headers || {}),
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function getFrameworkAgentRuntimeStatus(): Promise<FrameworkAgentRuntimeStatus> {
  if (!isConfigured()) {
    return { configured: false, available: false, safe: false, agents: [] };
  }
  try {
    const response = await requestAgentRuntime("health");
    if (!response.ok) {
      return {
        configured: true,
        available: false,
        safe: false,
        agents: [],
        error: `Runtime health check returned HTTP ${response.status}.`,
      };
    }
    const payload = await response.json() as { status?: unknown; frameworks?: unknown; toolsEnabled?: unknown };
    const frameworkIds = Array.isArray(payload.frameworks)
      ? payload.frameworks.filter((entry): entry is string => typeof entry === "string")
      : [];
    const agents = FRAMEWORK_AGENT_IDS.filter(agent => frameworkIds.includes(agent));
    return {
      configured: true,
      available: payload.status === "ok",
      safe: payload.toolsEnabled === false && agents.length === FRAMEWORK_AGENT_IDS.length,
      agents,
    };
  } catch (error) {
    return {
      configured: true,
      available: false,
      safe: false,
      agents: [],
      error: error instanceof Error ? error.message : "Unknown runtime health-check failure.",
    };
  }
}

export async function askFrameworkAgent(input: {
  agentId: FrameworkAgentId;
  systemPrompt: string;
  prompt: string;
}): Promise<string> {
  const response = await requestAgentRuntime("v1/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_id: input.agentId,
      system_prompt: input.systemPrompt,
      prompt: input.prompt,
    }),
  });
  if (!response.ok) {
    throw new Error(`Framework agent runtime returned HTTP ${response.status}.`);
  }
  const payload = await response.json() as { text?: unknown };
  if (typeof payload.text !== "string" || !payload.text.trim()) {
    throw new Error("Framework agent runtime returned an empty response.");
  }
  return payload.text.trim();
}
