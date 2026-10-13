import { timingSafeEqual } from "node:crypto";

type ProcessMemoryMetrics = Pick<NodeJS.MemoryUsage, "rss" | "heapTotal" | "heapUsed" | "external">;

export function isValidPrometheusBearerToken(
  authorizationHeader: string | undefined,
  expectedToken: string
): boolean {
  if (!expectedToken || !authorizationHeader?.startsWith("Bearer ")) return false;

  const providedToken = Buffer.from(authorizationHeader.slice("Bearer ".length));
  const configuredToken = Buffer.from(expectedToken);
  return providedToken.length === configuredToken.length && timingSafeEqual(providedToken, configuredToken);
}

export function renderPrometheusProcessMetrics(
  uptimeSeconds: number,
  memory: ProcessMemoryMetrics,
  databaseReady: 0 | 1
): string {
  const metrics = [
    ["legalos_process_uptime_seconds", "Process uptime in seconds.", uptimeSeconds],
    ["legalos_process_resident_memory_bytes", "Resident memory size in bytes.", memory.rss],
    ["legalos_process_heap_total_bytes", "V8 heap total in bytes.", memory.heapTotal],
    ["legalos_process_heap_used_bytes", "V8 heap used in bytes.", memory.heapUsed],
    ["legalos_process_external_memory_bytes", "External memory in bytes.", memory.external],
    ["legalos_database_ready", "Whether the primary SQLite database accepts a readiness query.", databaseReady],
  ] as const;

  return metrics
    .map(([name, help, value]) => {
      if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`Invalid value for Prometheus metric ${name}.`);
      }
      return `# HELP ${name} ${help}\n# TYPE ${name} gauge\n${name} ${value}`;
    })
    .join("\n")
    .concat("\n");
}
