import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidPrometheusBearerToken, renderPrometheusProcessMetrics } from "./prometheusMetrics";

test("accepts only a bearer token that exactly matches the configured secret", () => {
  assert.equal(isValidPrometheusBearerToken("Bearer monitoring-secret", "monitoring-secret"), true);
  assert.equal(isValidPrometheusBearerToken("Bearer wrong-secret", "monitoring-secret"), false);
  assert.equal(isValidPrometheusBearerToken("monitoring-secret", "monitoring-secret"), false);
  assert.equal(isValidPrometheusBearerToken("Bearer monitoring-secret", ""), false);
});

test("renders Prometheus exposition with process-only metrics and no labels", () => {
  assert.equal(
    renderPrometheusProcessMetrics(12.5, {
      rss: 1024,
      heapTotal: 512,
      heapUsed: 256,
      external: 64,
    }, 1),
    [
      "# HELP legalos_process_uptime_seconds Process uptime in seconds.",
      "# TYPE legalos_process_uptime_seconds gauge",
      "legalos_process_uptime_seconds 12.5",
      "# HELP legalos_process_resident_memory_bytes Resident memory size in bytes.",
      "# TYPE legalos_process_resident_memory_bytes gauge",
      "legalos_process_resident_memory_bytes 1024",
      "# HELP legalos_process_heap_total_bytes V8 heap total in bytes.",
      "# TYPE legalos_process_heap_total_bytes gauge",
      "legalos_process_heap_total_bytes 512",
      "# HELP legalos_process_heap_used_bytes V8 heap used in bytes.",
      "# TYPE legalos_process_heap_used_bytes gauge",
      "legalos_process_heap_used_bytes 256",
      "# HELP legalos_process_external_memory_bytes External memory in bytes.",
      "# TYPE legalos_process_external_memory_bytes gauge",
      "legalos_process_external_memory_bytes 64",
      "# HELP legalos_database_ready Whether the primary SQLite database accepts a readiness query.",
      "# TYPE legalos_database_ready gauge",
      "legalos_database_ready 1",
      "",
    ].join("\n")
  );
});
