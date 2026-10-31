export type AiRuntimePresentation = {
  status: "unconfirmed" | "configured" | "degraded";
  label: string;
};

export type SystemHealthPresentation = {
  tone: "online" | "offline" | "unknown" | "configured" | "degraded" | "unavailable";
  label: string;
};

export type FirestoreSyncRuntimeStatus =
  | "configured"
  | "sync-disabled"
  | "degraded"
  | "unavailable"
  | "unknown";

export function getFirestoreSyncRuntimeStatus(payload: unknown): FirestoreSyncRuntimeStatus {
  if (!payload || typeof payload !== "object") return "unknown";
  const firestore = payload as {
    status?: unknown;
    outboundSyncEnabled?: unknown;
    startupImportEnabled?: unknown;
    realtimeSyncEnabled?: unknown;
  };
  if (firestore.status === "degraded") return "degraded";
  if (firestore.status === "unavailable") return "unavailable";
  if (firestore.status !== "available") return "unknown";

  return firestore.outboundSyncEnabled === true
    || firestore.startupImportEnabled === true
    || firestore.realtimeSyncEnabled === true
    ? "configured"
    : "sync-disabled";
}

export function isFirestoreSyncAuditEnabled(payload: unknown): boolean {
  return getFirestoreSyncRuntimeStatus(payload) === "configured";
}

export function getSystemHealthPresentation(status: string, language = "vi"): SystemHealthPresentation {
  const isVi = language === "vi";
  if (status === "online" || status === "managed") {
    return { tone: "online", label: isVi ? "Đang hoạt động" : "Online" };
  }
  if (status === "sync-disabled") {
    return {
      tone: "configured",
      label: isVi ? "Khả dụng · đồng bộ đang tắt" : "Available · sync disabled",
    };
  }
  if (status === "offline") {
    return { tone: "offline", label: isVi ? "Ngoại tuyến" : "Offline" };
  }
  if (status === "unavailable") {
    return { tone: "unavailable", label: isVi ? "Không khả dụng" : "Unavailable" };
  }
  if (status === "configured") {
    return { tone: "configured", label: isVi ? "Đã cấu hình · chưa xác minh" : "Configured · unverified" };
  }
  if (status === "degraded") {
    return { tone: "degraded", label: isVi ? "Suy giảm · cần kiểm tra" : "Degraded · check required" };
  }
  return { tone: "unknown", label: isVi ? "Chưa xác định" : "Unconfirmed" };
}

export function getAiRuntimePresentation(payload: unknown, language = "vi"): AiRuntimePresentation {
  const isVi = language === "vi";
  if (!payload || typeof payload !== "object" || !("state" in payload)) {
    return { status: "unconfirmed", label: isVi ? "Chưa xác minh trạng thái AI" : "AI status unverified" };
  }

  const state = (payload as { state?: unknown }).state;
  if (state === "DEGRADED") {
    return { status: "degraded", label: isVi ? "Dịch vụ AI đang suy giảm" : "AI service is degraded" };
  }
  if (state === "READY") {
    if ("lastRunStatus" in payload && payload.lastRunStatus === "error") {
      return {
        status: "degraded",
        label: isVi ? "Lần chạy AI gần nhất thất bại · kết nối cần kiểm tra" : "Latest AI run failed · connection needs review",
      };
    }
    return {
      status: "configured",
      label: isVi ? "Đã cấu hình · kết nối chưa xác minh" : "Configured · connection unverified",
    };
  }
  if (state === "DISABLED") {
    return { status: "unconfirmed", label: isVi ? "AI đang tắt trong cấu hình" : "AI is disabled in configuration" };
  }
  if (state === "NOT_CONFIGURED") {
    return { status: "unconfirmed", label: isVi ? "Chưa cấu hình provider AI" : "No AI provider configured" };
  }

  return { status: "unconfirmed", label: isVi ? "Chưa xác minh trạng thái AI" : "AI status unverified" };
}
