export type TelephonyCallStatus = "DIALING" | "RINGING" | "CONNECTED" | "ENDED" | "MISSED" | "FAILED" | "REJECTED" | "BUSY";

export function isValidDtmfDigit(value: unknown): value is string {
  return typeof value === "string" && /^[0-9*#]$/.test(value);
}

export function normalizeTelephonyCallStatus(value: unknown): TelephonyCallStatus | null {
  const status = String(value || "").trim().toUpperCase();
  if (["ANSWERED", "CONNECTED", "IN_CALL"].includes(status)) return "CONNECTED";
  if (["HANGUP", "HUNG_UP", "COMPLETED", "ENDED"].includes(status)) return "ENDED";
  if (["NO_ANSWER", "NO-ANSWER", "MISSED"].includes(status)) return "MISSED";
  if (["DIALING", "RINGING", "FAILED", "REJECTED", "BUSY"].includes(status)) return status as TelephonyCallStatus;
  return null;
}

export function isTerminalTelephonyStatus(status: TelephonyCallStatus): boolean {
  return ["ENDED", "MISSED", "FAILED", "REJECTED", "BUSY"].includes(status);
}

export function shouldApplyTelephonyCallStatus(
  currentStatus: unknown,
  incomingStatus: TelephonyCallStatus
): boolean {
  const current = normalizeTelephonyCallStatus(currentStatus);
  if (!current) return true;
  if (isTerminalTelephonyStatus(current)) return false;
  if (isTerminalTelephonyStatus(incomingStatus)) return true;

  const rank: Record<"DIALING" | "RINGING" | "CONNECTED", number> = {
    DIALING: 0,
    RINGING: 1,
    CONNECTED: 2,
  };
  return rank[incomingStatus as keyof typeof rank] >= rank[current as keyof typeof rank];
}

export function getCallControlOutcome(
  action: "answer" | "decline" | "mute" | "unmute" | "hold" | "resume",
  pending: boolean,
  callStatus: unknown
): "confirmed" | "pending" | "ended" {
  const status = normalizeTelephonyCallStatus(callStatus);

  if (action === "answer") {
    if (status === "CONNECTED") return "confirmed";
    if (status && isTerminalTelephonyStatus(status)) return "ended";
    return "pending";
  }

  if (action === "decline") {
    return status && isTerminalTelephonyStatus(status) ? "ended" : "pending";
  }

  return pending ? "pending" : "confirmed";
}

export function getInitialCallUiState(
  callStatus: unknown
): "idle" | "dialing" | "ringing" | "connected" | "failed" {
  const status = normalizeTelephonyCallStatus(callStatus);
  if (status === "CONNECTED") return "connected";
  if (status === "RINGING") return "ringing";
  if (status === "FAILED" || status === "BUSY") return "failed";
  if (status && isTerminalTelephonyStatus(status)) return "idle";
  return "dialing";
}