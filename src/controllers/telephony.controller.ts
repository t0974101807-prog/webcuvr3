import { Router, Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";
import db from "../db/database";
import { auth } from "../middleware/auth";
import { activeCalls } from "../modules/calls/calls.routes";
import {
  normalizeTelephonyCallStatus,
  isTerminalTelephonyStatus,
  isValidDtmfDigit,
  shouldApplyTelephonyCallStatus,
} from "./telephonyState";
import { mapRoleToDb } from "../utils/role";
import { isTelephonySimulationEnabled } from "./telephony.simulation";

const router = Router();

// Track ongoing click-to-call sessions
export const activeVoipCalls = new Map<string, any>();

function persistCallStatus(call: any, status: string, endedAt?: string) {
  const finalStatus = String(status).toLowerCase();
  const duration = call.answer_time
    ? Math.max(0, Math.floor(((endedAt ? Date.parse(endedAt) : Date.now()) - Date.parse(call.answer_time)) / 1000))
    : 0;
  const endedCall = { ...call, status: finalStatus, end_time: endedAt || null, duration };
  db.prepare(`
    INSERT INTO voip_calls (
      id, name, phone, phone_number, type, direction, duration, timestamp, start_time, answer_time, end_time,
      staffName, employee_id, staffRole, branch, office_id, status, hasRecording, recordingUrl,
      dossierId, gateway, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      duration = excluded.duration, status = excluded.status, answer_time = COALESCE(excluded.answer_time, voip_calls.answer_time),
      end_time = excluded.end_time, hasRecording = excluded.hasRecording, recordingUrl = excluded.recordingUrl,
      updated_at = excluded.updated_at
  `).run(
    endedCall.id, endedCall.name, endedCall.phone, endedCall.phone,
    endedCall.direction === "INBOUND" ? "incoming" : "outgoing", endedCall.direction || "OUTBOUND", duration,
    endedCall.start_time, endedCall.start_time, endedCall.answer_time || null, endedCall.end_time,
    endedCall.staffName, endedCall.staffName, endedCall.staffRole || "", endedCall.branch || "", endedCall.branch || "",
    finalStatus, endedCall.recordingUrl ? 1 : 0, endedCall.recordingUrl || null, endedCall.dossierId || null,
    endedCall.gateway || "yeastar", endedCall.start_time, new Date().toISOString()
  );
  return endedCall;
}

function applyGatewayStatus(req: Request, call: any, status: string, details: any = {}) {
  const normalizedStatus = normalizeTelephonyCallStatus(status);
  if (!normalizedStatus || !shouldApplyTelephonyCallStatus(call.status, normalizedStatus)) return call;

  const eventTime = String(details.eventTime || details.timestamp || new Date().toISOString());
  const updated = {
    ...call,
    status: normalizedStatus,
    answer_time: normalizedStatus === "CONNECTED" ? (details.answerTime || call.answer_time || eventTime) : call.answer_time,
    recordingUrl: typeof details.recordingUrl === "string" ? details.recordingUrl : call.recordingUrl || null,
    updated_at: eventTime
  };
  const terminal = isTerminalTelephonyStatus(normalizedStatus);
  const io = req.app.get("io");
  if (terminal) {
    const endedCall = persistCallStatus(updated, normalizedStatus, details.endTime || eventTime);
    activeVoipCalls.delete(call.id);
    activeCalls.delete(call.id);
    io?.to(`chat_user_${endedCall.ownerUserId}`).emit("telephony_ended", endedCall);
    io?.to("erp_users").emit("telephony_ended", endedCall);
    io?.to("erp_users").emit("call_ended", endedCall);
    io?.to("erp_users").emit("call_log_updated", endedCall);
    return endedCall;
  }

  activeVoipCalls.set(call.id, updated);
  activeCalls.set(call.id, updated);
  if (normalizedStatus === "CONNECTED") {
    db.prepare(`
      INSERT INTO voip_calls (id, name, phone, phone_number, type, direction, duration, timestamp, start_time, answer_time,
        staffName, employee_id, staffRole, branch, office_id, status, hasRecording, recordingUrl, dossierId, gateway, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 'connected', ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status = 'connected', answer_time = excluded.answer_time, updated_at = excluded.updated_at
    `).run(updated.id, updated.name, updated.phone, updated.phone,
      updated.direction === "INBOUND" ? "incoming" : "outgoing", updated.direction || "OUTBOUND", updated.start_time, updated.start_time, updated.answer_time,
      updated.staffName, updated.staffName, updated.staffRole || "", updated.branch || "", updated.branch || "",
      updated.recordingUrl ? 1 : 0, updated.recordingUrl, updated.dossierId || null, updated.gateway || "yeastar", updated.start_time, eventTime);
  }

  const eventName = normalizedStatus === "RINGING"
    ? (updated.direction === "INBOUND" ? "telephony_incoming_call" : "telephony_ringing")
    : normalizedStatus === "CONNECTED" ? "telephony_connected" : "telephony_dialing";
  io?.to(`chat_user_${updated.ownerUserId}`).emit(eventName, updated);
  io?.to("erp_users").emit(eventName, updated);
  return updated;
}

router.get("/status", auth, (_req: Request, res: Response) => {
  const gatewayUrl = process.env.TELEPHONY_GATEWAY_URL?.trim();
  const simulationEnabled = isTelephonySimulationEnabled();
  res.json({
    configured: Boolean(gatewayUrl),
    simulationEnabled,
    mode: gatewayUrl ? "gateway" : simulationEnabled ? "simulation" : "unconfigured"
  });
});

router.post("/simulate-incoming", auth, (req: Request, res: Response) => {
  if (!isTelephonySimulationEnabled()) {
    return res.status(403).json({ success: false, error: "Incoming simulation is disabled." });
  }
  const user = (req as any).user || (req as any).session?.user;
  if (!user?.id) return res.status(401).json({ success: false, error: "Yêu cầu đăng nhập." });
  const call = {
    id: `call-sim-${Date.now()}`,
    ownerUserId: String(user.id),
    direction: "INBOUND",
    phone: String((req.body as any)?.phone || "0900000000"),
    name: String((req.body as any)?.name || "Cuộc gọi mô phỏng"),
    dossierId: (req.body as any)?.dossierId || null,
    staffName: user.name || user.username,
    staffRole: user.role || "",
    branch: user.branch || "",
    gateway: "simulation",
    isSimulation: true,
    status: "RINGING",
    start_time: new Date().toISOString()
  };
  activeVoipCalls.set(call.id, call);
  activeCalls.set(call.id, call);
  req.app.get("io")?.to(`chat_user_${user.id}`).emit("telephony_incoming_call", call);
  res.json({ success: true, call });
});

router.post("/control", auth, async (req: Request, res: Response) => {
  const user = (req as any).user || (req as any).session?.user;
  const sessionId = String((req.body as any)?.sessionId || "");
  const action = String((req.body as any)?.action || "").toLowerCase();
  const call = activeVoipCalls.get(sessionId);
  if (!call) return res.status(404).json({ success: false, error: "Không tìm thấy cuộc gọi đang hoạt động." });
  if (String(call.ownerUserId) !== String(user?.id) && !["admin", "director", "controller"].includes(mapRoleToDb(user?.role))) {
    return res.status(403).json({ success: false, error: "Không có quyền điều khiển cuộc gọi này." });
  }
  if (!["mute", "unmute", "hold", "resume", "dtmf", "answer", "decline"].includes(action)) {
    return res.status(400).json({ success: false, error: "Thao tác cuộc gọi không hợp lệ." });
  }
  if (action === "dtmf" && !isValidDtmfDigit((req.body as any)?.digit)) {
    return res.status(400).json({ success: false, error: "Phím DTMF không hợp lệ." });
  }
  if (action === "dtmf" && String(call.status).toUpperCase() !== "CONNECTED") {
    return res.status(409).json({ success: false, error: "Chỉ có thể gửi DTMF khi cuộc gọi đã kết nối." });
  }

  if (call.isSimulation) {
    if (action === "answer") {
      const updated = applyGatewayStatus(req, call, "CONNECTED");
      return res.json({ success: true, simulation: true, call: updated });
    }
    if (action === "decline") {
      const updated = applyGatewayStatus(req, call, "MISSED");
      return res.json({ success: true, simulation: true, call: updated });
    }
    return res.json({ success: true, simulation: true, action });
  }
  const gatewayUrl = process.env.TELEPHONY_GATEWAY_URL;
  if (!gatewayUrl) return res.status(503).json({ success: false, error: "Chưa cấu hình tổng đài." });
  try {
    const gatewaySecret = process.env.TELEPHONY_GATEWAY_SECRET;
    const result = await fetch(gatewayUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(gatewaySecret ? { Authorization: `Bearer ${gatewaySecret}` } : {}) },
      body: JSON.stringify({ action, sessionId, ...(action === "dtmf" ? { digit: (req.body as any).digit } : {}) })
    });
    if (!result.ok) return res.status(502).json({ success: false, error: "Tổng đài từ chối thao tác điều khiển." });
    const response = await result.json().catch(() => ({}));
    const responseStatus = normalizeTelephonyCallStatus(response.status);
    if ((action === "answer" || action === "decline") && responseStatus) {
      const updated = applyGatewayStatus(req, call, responseStatus, response);
      return res.json({ success: true, pending: !isTerminalTelephonyStatus(responseStatus) && responseStatus !== "CONNECTED", call: updated });
    }
    return res.json({ success: true, pending: action === "answer" || action === "decline", data: response });
  } catch (error: any) {
    return res.status(502).json({ success: false, error: error.message || "Không kết nối được tổng đài." });
  }
});

router.post("/gateway/callback", (req: Request, res: Response) => {
  const secret = process.env.TELEPHONY_WEBHOOK_SECRET || "";
  const provided = String(req.header("x-telephony-secret") || "");
  if (!secret || !provided || secret.length !== provided.length || !timingSafeEqual(Buffer.from(secret), Buffer.from(provided))) {
    return res.status(401).json({ success: false, error: "Invalid telephony callback credentials." });
  }

  const callId = String((req.body as any)?.sessionId || (req.body as any)?.callId || "");
  const status = normalizeTelephonyCallStatus((req.body as any)?.status || (req.body as any)?.event);
  let call = activeVoipCalls.get(callId);
  if (!call && status === "RINGING" && String((req.body as any)?.direction || "").toUpperCase() === "INBOUND") {
    const userId = Number((req.body as any)?.userId);
    const user = Number.isSafeInteger(userId)
      ? db.prepare("SELECT id, name, username, role, branch FROM users WHERE id = ?").get(userId) as any
      : null;
    if (!user || mapRoleToDb(user.role) === "user" || mapRoleToDb(user.role) === "partner") {
      return res.status(404).json({ success: false, error: "Inbound call target was not found." });
    }
    call = {
      id: callId,
      ownerUserId: String(user.id),
      direction: "INBOUND",
      phone: String((req.body as any)?.phone || ""),
      name: String((req.body as any)?.name || "Cuộc gọi đến"),
      dossierId: (req.body as any)?.dossierId,
      staffName: user.name || user.username,
      staffRole: user.role,
      branch: user.branch,
      gateway: "configured",
      status: "RINGING",
      start_time: String((req.body as any)?.eventTime || new Date().toISOString())
    };
  }
  if (!call || !status) return res.status(404).json({ success: false, error: "Unknown call or unsupported status." });
  const updated = applyGatewayStatus(req, call, status, req.body);
  res.json({ success: true, call: updated });
});

/**
 * POST /api/telephony/click-to-call
 * Initiates click-to-call session by communicating with VoIP gateway (e.g. Yeastart, FPT VCC, or simulation)
 */
router.post("/click-to-call", auth, async (req: Request, res: Response) => {
  try {
    const { phone, dossierId, name } = req.body;

    if (!phone) {
      return res.status(400).json({ success: false, error: "Số điện thoại là bắt buộc" });
    }

    const sessionUser = (req as any).user || (req as any).session?.user;
    if (!sessionUser?.id) return res.status(401).json({ success: false, error: "Yêu cầu đăng nhập." });
    const callId = `call_voip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;


    const simulationEnabled = isTelephonySimulationEnabled();
    const gatewayUrl = simulationEnabled ? undefined : process.env.TELEPHONY_GATEWAY_URL;
    if (!gatewayUrl && !simulationEnabled) {
      return res.status(503).json({
        success: false,
        error: "Chưa cấu hình TELEPHONY_GATEWAY_URL. Cuộc gọi chưa được thực hiện.",
        code: "TELEPHONY_NOT_CONFIGURED"
      });
    }

    let gatewayResponse: any = { status: "simulation", message: "Chế độ mô phỏng đã bật", sessionId: callId };
    if (gatewayUrl) {
      const gatewaySecret = process.env.TELEPHONY_GATEWAY_SECRET;
      const gatewayResult = await fetch(gatewayUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(gatewaySecret ? { Authorization: `Bearer ${gatewaySecret}` } : {}),
          ...(process.env.TELEPHONY_WEBHOOK_SECRET ? { "X-Callback-Secret": process.env.TELEPHONY_WEBHOOK_SECRET } : {})
        },
        body: JSON.stringify({ phone, dossierId, name, sessionId: callId, requestedBy: sessionUser.name, callbackUrl: process.env.TELEPHONY_CALLBACK_URL || null })
      });
      const responseText = await gatewayResult.text();
      if (!gatewayResult.ok) {
        return res.status(502).json({ success: false, error: `VoIP gateway từ chối yêu cầu (${gatewayResult.status}).` });
      }
      try { gatewayResponse = JSON.parse(responseText); } catch { gatewayResponse = { status: "dispatched" }; }
    }

    // Store active VoIP call state
    const callSession = {
      id: callId,
      phone,
      dossierId,
      name: name || "Khách hàng",
      staffName: sessionUser.name,
      ownerUserId: String(sessionUser.id),
      staffRole: sessionUser.role || "",
      branch: sessionUser.branch || "",
      status: "DIALING",
      start_time: new Date().toISOString(),
      direction: "OUTBOUND",
      gateway: gatewayUrl ? "configured" : "simulation",
      isSimulation: !gatewayUrl && simulationEnabled,
      recordingUrl: null
    };
    const gatewayStatus = normalizeTelephonyCallStatus(gatewayResponse.status) || "DIALING";
    const activeSession = applyGatewayStatus(req, callSession, gatewayStatus, gatewayResponse);

    if (!gatewayUrl && simulationEnabled) {
      setTimeout(() => {
        const active = activeVoipCalls.get(callId);
        if (active) applyGatewayStatus(req, active, "RINGING");
      }, 1500).unref?.();
      setTimeout(() => {
        const active = activeVoipCalls.get(callId);
        if (active) applyGatewayStatus(req, active, "CONNECTED");
      }, 4000).unref?.();
    }

    return res.json({
      success: true,
      data: gatewayResponse,
      session: activeSession
    });
  } catch (error: any) {
    console.error("[Telephony Click-to-Call Error]:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/telephony/hangup
 * Terminates active click-to-call session
 */
router.post("/hangup", auth, (req: Request, res: Response) => {
  void (async () => {
  try {
    const { sessionId } = req.body;
    
    // Find first active call if sessionId is not specified
    let targetSessionId = sessionId;
    if (!targetSessionId && activeVoipCalls.size > 0) {
      targetSessionId = Array.from(activeVoipCalls.keys())[0];
    }

    if (!targetSessionId || !activeVoipCalls.has(targetSessionId)) {
      return res.json({ success: true, message: "No active VoIP session found to hang up" });
    }

    const callSession = activeVoipCalls.get(targetSessionId);
    const user = (req as any).user || (req as any).session?.user;
    if (String(callSession.ownerUserId) !== String(user?.id) && !["admin", "director", "controller"].includes(String(user?.role || "").toLowerCase())) {
      return res.status(403).json({ success: false, error: "Bạn không có quyền kết thúc cuộc gọi này." });
    }

    if (!callSession.isSimulation) {
      const gatewayUrl = process.env.TELEPHONY_GATEWAY_URL;
      if (!gatewayUrl) return res.status(503).json({ success: false, error: "Chưa cấu hình tổng đài." });
      const gatewaySecret = process.env.TELEPHONY_GATEWAY_SECRET;
      const gatewayResult = await fetch(gatewayUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(gatewaySecret ? { Authorization: `Bearer ${gatewaySecret}` } : {}) },
        body: JSON.stringify({ action: "hangup", sessionId: targetSessionId })
      });
      if (!gatewayResult.ok) return res.status(502).json({ success: false, error: "Tổng đài chưa xác nhận kết thúc cuộc gọi." });
      const payload = await gatewayResult.json().catch(() => ({}));
      const finalStatus = normalizeTelephonyCallStatus(payload.status);
      if (finalStatus && isTerminalTelephonyStatus(finalStatus)) {
        const endedCall = applyGatewayStatus(req, callSession, finalStatus, payload);
        return res.json({ success: true, pending: false, session: endedCall });
      }
      return res.json({ success: true, pending: true, message: "Đã gửi yêu cầu kết thúc; chờ callback tổng đài xác nhận.", session: callSession });
    }

    const end_time = new Date().toISOString();
    const endedSession = applyGatewayStatus(req, callSession, "ENDED", { endTime: end_time });
    return res.json({ success: true, message: "Simulation call ended.", session: endedSession });
  } catch (error: any) {
    console.error("[Telephony Hangup Error]:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
  })();
});

export default router;
