import { randomUUID } from "node:crypto";
import { config } from "../../config/env";

export type ExternalResearchSource = {
  title: string;
  url: string;
  excerpt: string;
  sourceType: "external_research";
};

function normalizeTaskRef(payload: any): string | null {
  const taskRef = typeof payload?.task_ref === "string" ? payload.task_ref : "";
  const match = taskRef.match(/^task:(.+)$/);
  return match?.[1] || null;
}

function normalizeSource(item: any, index: number): ExternalResearchSource | null {
  if (!item || typeof item !== "object") return null;
  const url = typeof item.url === "string"
    ? item.url
    : typeof item.link === "string"
      ? item.link
      : typeof item.source_url === "string"
        ? item.source_url
        : "";
  if (!url) return null;
  return {
    title: String(item.title || item.name || `Nguồn công khai ${index + 1}`).slice(0, 300),
    url: url.slice(0, 2048),
    excerpt: String(item.snippet || item.excerpt || item.content || item.summary || "").slice(0, 2400),
    sourceType: "external_research",
  };
}

export async function searchAgentReach(query: string, limit = 5): Promise<ExternalResearchSource[]> {
  if (!config.AGENT_REACH_API_KEY || !query.trim()) return [];

  const maxResults = Math.max(1, Math.min(limit, 10));
  let response: Response;
  try {
    response = await fetch(`${config.AGENT_REACH_API_URL}/v1/search`, {
      method: "POST",
    headers: {
      Authorization: `Bearer ${config.AGENT_REACH_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: query.trim().slice(0, 4000),
      idempotency_key: randomUUID(),
      wait_seconds: 20,
      max_charge_micro_usd: config.AGENT_REACH_MAX_CHARGE_MICRO_USD,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return [];
  }

  const payload = await response.json().catch(() => null) as any;
  if (!response.ok) return [];

  const taskId = normalizeTaskRef(payload);
  if (taskId && payload?.status !== "ok") {
    try {
      const taskResponse = await fetch(`${config.AGENT_REACH_API_URL}/v1/tasks/${encodeURIComponent(taskId)}?wait_seconds=20`, {
        headers: { Authorization: `Bearer ${config.AGENT_REACH_API_KEY}` },
        signal: AbortSignal.timeout(30_000),
      });
      const taskPayload = await taskResponse.json().catch(() => null) as any;
      if (!taskResponse.ok) return [];
      Object.assign(payload || {}, taskPayload || {});
    } catch {
      return [];
    }
  }

  const candidates = Array.isArray(payload?.results)
    ? payload.results
    : Array.isArray(payload?.data?.results)
      ? payload.data.results
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

  return candidates
    .map(normalizeSource)
    .filter((source: ExternalResearchSource | null): source is ExternalResearchSource => Boolean(source))
    .slice(0, maxResults);
}
