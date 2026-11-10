export const FRAMEWORK_AGENT_IDS = ["langgraph", "autogen", "crewai", "smolagents"] as const;
export type FrameworkAgentId = typeof FRAMEWORK_AGENT_IDS[number];
