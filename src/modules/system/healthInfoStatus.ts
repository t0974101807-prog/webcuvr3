export type HealthInfoAiState = "READY" | "NOT_CONFIGURED" | "DISABLED" | "DEGRADED";

export function isDatabaseReady(checkDatabase: () => unknown): boolean {
  try {
    return Boolean(checkDatabase());
  } catch (error) {
    console.error("[Health] Database readiness query failed:", error);
    return false;
  }
}

export function getHealthInfoStatus(
  checkDatabase: () => unknown,
  aiState: HealthInfoAiState
): { coreStatus: "HEALTHY" | "DEGRADED"; aiTier: string } {
  return {
    coreStatus: isDatabaseReady(checkDatabase) ? "HEALTHY" : "DEGRADED",
    aiTier: aiState === "READY" ? "CONFIGURED_UNVERIFIED" : aiState
  };
}
