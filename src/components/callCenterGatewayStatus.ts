export type CallCenterGatewayStatus = "configured" | "simulation" | "unconfigured" | "unknown";
export type CallCenterLanguage = "vi" | "en";

export function getCallCenterGatewayStatus(response: unknown): CallCenterGatewayStatus {
  if (!response || typeof response !== "object") return "unknown";

  const status = response as Record<string, unknown>;
  if (status.mode === "gateway" && status.configured === true) return "configured";
  if (status.mode === "simulation" && status.simulationEnabled === true) return "simulation";
  if (status.mode === "unconfigured" && status.configured === false) return "unconfigured";
  return "unknown";
}

export function getCallCenterGatewayStatusLabel(
  status: CallCenterGatewayStatus,
  language: CallCenterLanguage
): string {
  const labels: Record<CallCenterGatewayStatus, Record<CallCenterLanguage, string>> = {
    configured: { vi: "Đã cấu hình", en: "Configured" },
    simulation: { vi: "Đang mô phỏng", en: "Simulating" },
    unconfigured: { vi: "Chưa cấu hình", en: "Not configured" },
    unknown: { vi: "Không xác định", en: "Unknown" }
  };
  return labels[status][language];
}
