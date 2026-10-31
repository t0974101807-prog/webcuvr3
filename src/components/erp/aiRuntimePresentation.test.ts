import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getAiRuntimePresentation,
  getFirestoreSyncRuntimeStatus,
  isFirestoreSyncAuditEnabled,
  getSystemHealthPresentation,
} from "./aiRuntimePresentation";

test("labels a configured AI runtime without claiming a verified provider connection", () => {
  assert.deepEqual(
    getAiRuntimePresentation({ state: "READY", enabled: true, tokenConfigured: true }),
    { status: "configured", label: "Đã cấu hình · kết nối chưa xác minh" }
  );
});

test("a successful historical inference still requires a current connection check", () => {
  assert.deepEqual(
    getAiRuntimePresentation({
      state: "READY",
      enabled: true,
      tokenConfigured: true,
      lastRunStatus: "success",
      lastRunAt: "2026-10-10T10:02:45.029Z",
    }),
    { status: "configured", label: "Đã cấu hình · kết nối chưa xác minh" }
  );
});

test("reports a configured AI runtime with recent failures as degraded", () => {
  assert.deepEqual(
    getAiRuntimePresentation({ state: "DEGRADED", enabled: true, tokenConfigured: true }),
    { status: "degraded", label: "Dịch vụ AI đang suy giảm" }
  );
});

test("does not present a configured runtime as healthy after its latest run failed", () => {
  assert.deepEqual(
    getAiRuntimePresentation({ state: "READY", enabled: true, tokenConfigured: true, lastRunStatus: "error" }),
    { status: "degraded", label: "Lần chạy AI gần nhất thất bại · kết nối cần kiểm tra" }
  );
});

test("localizes the AI runtime status for English dashboards", () => {
  assert.deepEqual(
    getAiRuntimePresentation({ state: "READY", lastRunStatus: "error" }, "en"),
    { status: "degraded", label: "Latest AI run failed · connection needs review" }
  );
});

test("distinguishes disabled and unconfigured AI runtimes", () => {
  assert.deepEqual(
    getAiRuntimePresentation({ state: "DISABLED", enabled: false, tokenConfigured: true }),
    { status: "unconfirmed", label: "AI đang tắt trong cấu hình" }
  );
  assert.deepEqual(
    getAiRuntimePresentation({ state: "NOT_CONFIGURED", enabled: true, tokenConfigured: false }),
    { status: "unconfirmed", label: "Chưa cấu hình provider AI" }
  );
});

test("treats an invalid AI status payload as unconfirmed", () => {
  assert.deepEqual(getAiRuntimePresentation(null), {
    status: "unconfirmed",
    label: "Chưa xác minh trạng thái AI"
  });
});

test("system health labels configured, degraded, and offline services distinctly", () => {
  assert.deepEqual(getSystemHealthPresentation("configured"), {
    tone: "configured",
    label: "Đã cấu hình · chưa xác minh"
  });
  assert.deepEqual(getSystemHealthPresentation("degraded"), {
    tone: "degraded",
    label: "Suy giảm · cần kiểm tra"
  });
  assert.deepEqual(getSystemHealthPresentation("offline"), {
    tone: "offline",
    label: "Ngoại tuyến"
  });
  assert.deepEqual(getSystemHealthPresentation("unconfirmed"), {
    tone: "unknown",
    label: "Chưa xác định"
  });
});

test("system health presentation is localized for English", () => {
  assert.deepEqual(getSystemHealthPresentation("configured", "en"), {
    tone: "configured",
    label: "Configured · unverified"
  });
});

test("does not report an available Firestore client as syncing when all sync paths are disabled", () => {
  assert.equal(getFirestoreSyncRuntimeStatus({
    status: "available",
    outboundSyncEnabled: false,
    startupImportEnabled: false,
    realtimeSyncEnabled: false,
  }), "sync-disabled");
  assert.deepEqual(getSystemHealthPresentation("sync-disabled"), {
    tone: "configured",
    label: "Khả dụng · đồng bộ đang tắt",
  });
});

test("reports Firestore sync as configured without claiming a verified connection", () => {
  assert.equal(getFirestoreSyncRuntimeStatus({
    status: "available",
    outboundSyncEnabled: true,
    startupImportEnabled: false,
    realtimeSyncEnabled: false,
  }), "configured");
  assert.equal(getFirestoreSyncRuntimeStatus({ status: "degraded" }), "degraded");
  assert.equal(getFirestoreSyncRuntimeStatus({ status: "unavailable" }), "unavailable");
  assert.equal(getFirestoreSyncRuntimeStatus(null), "unknown");
});

test("enables Firestore audits only when sync is configured", () => {
  assert.equal(isFirestoreSyncAuditEnabled({
    status: "available",
    outboundSyncEnabled: true,
    startupImportEnabled: false,
    realtimeSyncEnabled: false,
  }), true);
  assert.equal(isFirestoreSyncAuditEnabled({
    status: "available",
    outboundSyncEnabled: false,
    startupImportEnabled: false,
    realtimeSyncEnabled: false,
  }), false);
  assert.equal(isFirestoreSyncAuditEnabled({ status: "unavailable" }), false);
});
