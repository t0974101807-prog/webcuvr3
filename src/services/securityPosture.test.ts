import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSecurityPosture } from "./securityPosture";

test("security posture reports healthy for fully isolated safe configuration", () => {
  const report = buildSecurityPosture({
    NODE_ENV: "production",
    APP_URL: "https://legalos.vn",
    CORS_ORIGIN: "https://legalos.vn",
    SESSION_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    AI_SECRETS_ENCRYPTION_KEY: "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
    CLOUDFLARE_TURNSTILE_SECRET_KEY: "synthetic-secret",
    CLOUDFLARE_TURNSTILE_SITE_KEY: "synthetic-site",
    CLOUDFLARE_R2_ACCOUNT_ID: "account123",
    CLOUDFLARE_R2_ACCESS_KEY_ID: "access",
    CLOUDFLARE_R2_SECRET_ACCESS_KEY: "secret",
    CLOUDFLARE_R2_BUCKET: "legalos-files",
    FIRESTORE_OUTBOUND_SYNC: "false",
    FIRESTORE_REALTIME_SYNC: "false",
    PROMETHEUS_METRICS_TOKEN_FILE: "/run/secrets/prometheus",
  } as NodeJS.ProcessEnv);

  assert.equal(report.overall, "healthy");
  assert.ok(report.checks.every((check) => check.status === "pass"));
  assert.ok(report.generatedAt);
});

test("security posture reports attention for optional integrations not configured", () => {
  const report = buildSecurityPosture({ NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(report.overall, "critical");
  assert.ok(report.checks.some((check) => check.id === "session-secret" && check.status === "fail"));
  assert.ok(report.checks.some((check) => check.id === "turnstile" && check.status === "warn"));
  assert.ok(report.checks.some((check) => check.id === "r2-storage" && check.status === "warn"));
});

test("security posture flags partial R2 configuration", () => {
  const report = buildSecurityPosture({
    CLOUDFLARE_R2_ACCOUNT_ID: "account123",
    CLOUDFLARE_R2_BUCKET: "legalos-files",
  } as NodeJS.ProcessEnv);

  const r2 = report.checks.find((check) => check.id === "r2-storage");
  assert.equal(r2?.status, "fail");
});
