import { randomUUID } from "node:crypto";
import { Router } from "express";
import { AccessToken } from "livekit-server-sdk";
import db from "../../db/database";
import { auth, checkResourceAccess } from "../../middleware/auth";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { mapRoleToDb } from "../../utils/role";
import { createMeetingInvite, verifyMeetingInvite } from "./meetingCapability";
import { activateDueMeetingAppointments } from "./meetingAppointmentScheduler";

const router = Router();
const roomNamePattern = /^[a-zA-Z0-9_-]{6,128}$/;
const MAX_MINUTES_BYTES = 1024 * 1024;
const MAX_MINUTES_TITLE_LENGTH = 150;

function sendApiError(res: any, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } });
}

function getAccessibleCase(user: any, caseId: string) {
  const record = SystemDataAccess.getRecordById(caseId);
  if (!record) return { record: null, status: 404 as const };
  if (!checkResourceAccess(user, "record", caseId)) return { record: null, status: 403 as const };
  return { record, status: null };
}

function canEditCase(user: any, record: any): boolean {
  const role = mapRoleToDb(user?.role);
  const permissions = db.prepare(
    "SELECT editAllRecords, editPersonalRecords FROM role_permissions WHERE role = ?",
  ).get(role) as { editAllRecords?: number; editPersonalRecords?: number } | undefined;
  const canEditAll = Boolean(permissions?.editAllRecords)
    || ["admin", "director", "deputyDirector", "controller"].includes(role);
  if (canEditAll) return true;
  if (!permissions?.editPersonalRecords) return false;

  const userName = String(user?.name || user?.username || "");
  const relatedStaff = Array.isArray(record.relatedStaff) ? record.relatedStaff : [];
  return record.mainAssignee === userName || relatedStaff.includes(userName);
}

function getMinutesPagination(query: Record<string, unknown>) {
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || !Number.isSafeInteger(offset) || offset < 0) {
    return null;
  }
  return { limit, offset };
}

function getLiveKitConfig() {
  const url = process.env.LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  return url && apiKey && apiSecret ? { url, apiKey, apiSecret } : null;
}

function getInternalUser(user: any) {
  const userId = Number(user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return null;
  return db.prepare(`
    SELECT id, username, name, role, COALESCE(account_type, 'INTERNAL') AS accountType
    FROM users WHERE id = ?
  `).get(userId) as {
    id: number;
    username: string;
    name: string | null;
    role: string;
    accountType: string;
  } | undefined;
}

async function issueParticipantToken(roomName: string, name: string, livekit: NonNullable<ReturnType<typeof getLiveKitConfig>>) {
  const accessToken = new AccessToken(livekit.apiKey, livekit.apiSecret, {
    identity: `participant-${randomUUID()}`,
    name: name.slice(0, 80),
    ttl: "2h"
  });
  accessToken.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true
  });
  return accessToken.toJwt();
}

router.get("/appointments", auth, (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới xem được lịch họp.");
  }
  try {
    const rows = db.prepare(`
      SELECT a.id, a.title, a.room_name AS roomName, a.starts_at AS startsAt,
        a.status, a.created_by AS createdBy, u.name AS creatorName
      FROM meeting_appointments a
      JOIN meeting_appointment_participants p
        ON p.appointment_id = a.id AND p.user_id = ?
      JOIN users u ON u.id = a.created_by
      WHERE a.status IN ('scheduled', 'live')
      ORDER BY CASE a.status WHEN 'live' THEN 0 ELSE 1 END, a.starts_at
      LIMIT 100
    `).all(user.id) as Array<Record<string, unknown> & { id: string }>;
    const getParticipants = db.prepare(`
      SELECT u.id, u.username, u.name
      FROM meeting_appointment_participants p
      JOIN users u ON u.id = p.user_id
      WHERE p.appointment_id = ? ORDER BY u.name, u.username
    `);
    return res.json(rows.map((row) => ({
      ...row,
      participants: getParticipants.all(row.id),
    })));
  } catch (error) {
    console.error("Unable to list meeting appointments:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể tải lịch họp.");
  }
});

router.post("/appointments", auth, (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới được lên lịch họp.");
  }
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const startsAt = typeof req.body?.startsAt === "string" ? new Date(req.body.startsAt) : new Date(Number.NaN);
  const rawParticipantIds = req.body?.participantIds;
  if (
    !title || title.length > 150 || !Number.isFinite(startsAt.getTime())
    || startsAt.getTime() < Date.now() + 30_000
    || startsAt.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000
    || (rawParticipantIds !== undefined
      && (!Array.isArray(rawParticipantIds) || rawParticipantIds.length > 49
        || rawParticipantIds.some((id: unknown) => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)))
  ) {
    return sendApiError(res, 422, "VALIDATION_ERROR", "Nhập tiêu đề hợp lệ, thời gian trong tương lai (tối đa một năm) và tối đa 49 người tham dự hợp lệ.");
  }
  try {
    const participantIds = [...new Set([user.id, ...(rawParticipantIds || []).map(Number)])];
    const placeholders = participantIds.map(() => "?").join(",");
    const internalParticipants = db.prepare(`
      SELECT id FROM users
      WHERE id IN (${placeholders}) AND COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
    `).all(...participantIds) as Array<{ id: number }>;
    if (internalParticipants.length !== participantIds.length) {
      return sendApiError(res, 422, "INVALID_PARTICIPANTS", "Danh sách có tài khoản không tồn tại hoặc không phải nhân sự nội bộ.");
    }

    const id = randomUUID();
    const roomName = `ad-${randomUUID()}`;
    const createdAt = new Date().toISOString();
    const createAppointment = db.transaction(() => {
      db.prepare(`
        INSERT INTO meeting_appointments (id, title, room_name, starts_at, status, created_by, created_at)
        VALUES (?, ?, ?, ?, 'scheduled', ?, ?)
      `).run(id, title, roomName, startsAt.toISOString(), user.id, createdAt);
      const addParticipant = db.prepare(`
        INSERT INTO meeting_appointment_participants (appointment_id, user_id) VALUES (?, ?)
      `);
      for (const participantId of participantIds) addParticipant.run(id, participantId);
      db.prepare(`
        INSERT INTO audit_logs (id, user, action, entityType, entityId, performedBy, performedAt, time, result, details)
        VALUES (?, ?, 'SCHEDULE_MEETING', 'meeting_appointments', ?, ?, ?, ?, 'SUCCESS', ?)
      `).run(
        randomUUID(),
        user.name || user.username,
        id,
        user.name || user.username,
        createdAt,
        createdAt,
        JSON.stringify({ startsAt: startsAt.toISOString(), participantIds }),
      );
    });
    createAppointment();
    const participants = db.prepare(`
      SELECT u.id, u.username, u.name
      FROM meeting_appointment_participants p JOIN users u ON u.id = p.user_id
      WHERE p.appointment_id = ? ORDER BY u.name, u.username
    `).all(id);
    const io = req.app.get("io");
    for (const participantId of participantIds) {
      io?.to(`chat_user_${participantId}`).emit("meeting_appointments_updated", { action: "created", id });
    }
    return res.status(201).json({
      id, title, roomName, startsAt: startsAt.toISOString(), status: "scheduled",
      createdBy: user.id, creatorName: user.name || user.username, participants,
      participantIds,
    });
  } catch (error) {
    console.error("Unable to schedule meeting appointment:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể tạo lịch họp.");
  }
});

router.post("/appointments/:appointmentId/cancel", auth, (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới được hủy lịch họp.");
  }
  try {
    const appointmentId = String(req.params.appointmentId || "");
    const appointment = db.prepare(`
      SELECT id, created_by AS createdBy, status
      FROM meeting_appointments WHERE id = ?
    `).get(appointmentId) as { id: string; createdBy: number; status: string } | undefined;
    if (!appointment) return sendApiError(res, 404, "APPOINTMENT_NOT_FOUND", "Không tìm thấy lịch họp.");
    if (appointment.createdBy !== user.id && !["admin", "director"].includes(mapRoleToDb(user.role))) {
      return sendApiError(res, 403, "FORBIDDEN", "Chỉ người tạo lịch hoặc quản trị viên mới được hủy lịch họp.");
    }
    if (appointment.status !== "scheduled") {
      return sendApiError(res, 409, "APPOINTMENT_ALREADY_STARTED", "Chỉ có thể hủy cuộc họp chưa bắt đầu.");
    }
    const cancellation = db.prepare(
      "UPDATE meeting_appointments SET status = 'cancelled' WHERE id = ? AND status = 'scheduled'",
    ).run(appointmentId);
    if (cancellation.changes === 0) {
      return sendApiError(res, 409, "APPOINTMENT_ALREADY_STARTED", "Lịch họp vừa bắt đầu hoặc đã được hủy.");
    }
    const participantIds = (db.prepare(
      "SELECT user_id AS userId FROM meeting_appointment_participants WHERE appointment_id = ?",
    ).all(appointmentId) as Array<{ userId: number }>).map(({ userId }) => userId);
    const io = req.app.get("io");
    for (const participantId of participantIds) {
      io?.to(`chat_user_${participantId}`).emit("meeting_appointments_updated", { action: "cancelled", id: appointmentId });
    }
    return res.json({ success: true, id: appointmentId, status: "cancelled" });
  } catch (error) {
    console.error("Unable to cancel meeting appointment:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể hủy lịch họp.");
  }
});

router.post("/appointments/:appointmentId/join", auth, async (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ được mời mới tham gia cuộc họp.");
  }
  try {
    activateDueMeetingAppointments(req.app.get("io"));
    const appointment = db.prepare(`
      SELECT a.id, a.title, a.room_name AS roomName, a.status
      FROM meeting_appointments a
      JOIN meeting_appointment_participants p ON p.appointment_id = a.id
      WHERE a.id = ? AND p.user_id = ?
    `).get(String(req.params.appointmentId || ""), user.id) as {
      id: string; title: string; roomName: string; status: string;
    } | undefined;
    if (!appointment) {
      return sendApiError(res, 404, "APPOINTMENT_NOT_FOUND", "Không tìm thấy cuộc họp hoặc bạn không nằm trong danh sách tham dự.");
    }
    if (appointment.status !== "live") {
      return sendApiError(res, 409, "MEETING_NOT_STARTED", "Cuộc họp chưa đến giờ bắt đầu.");
    }
    const livekit = getLiveKitConfig();
    if (!livekit) return sendApiError(res, 503, "LIVEKIT_NOT_CONFIGURED", "Dịch vụ họp LiveKit chưa được cấu hình.");
    const token = await issueParticipantToken(appointment.roomName, user.name || user.username, livekit);
    return res.json({
      success: true,
      appointmentId: appointment.id,
      roomName: appointment.roomName,
      roomTitle: appointment.title,
      token,
      url: livekit.url,
      name: user.name || user.username,
    });
  } catch (error) {
    console.error("Unable to join scheduled meeting:", error);
    return sendApiError(res, 503, "MEETING_JOIN_FAILED", "Không thể kết nối phòng họp.");
  }
});

router.post("/invites", auth, async (req: any, res: any) => {
  const user = req.user || req.session?.user;
  const role = mapRoleToDb(user?.role);
  if (!user?.id || !role || role === "user" || role === "partner") {
    return res.status(403).json({ error: "Chỉ nhân sự nội bộ mới được tạo phòng họp." });
  }

  const livekit = getLiveKitConfig();
  if (!livekit) return res.status(503).json({ error: "Dịch vụ họp LiveKit chưa được cấu hình." });

  try {
    const roomName = `ad-${randomUUID()}`;
    const inviteToken = createMeetingInvite(roomName, Number(user.id));
    const token = await issueParticipantToken(roomName, user.name || user.username || "Nhân sự Ánh Dương", livekit);
    res.json({ success: true, roomName, inviteToken, token, url: livekit.url });
  } catch (error) {
    console.error("Unable to create LiveKit meeting invite:", error);
    res.status(503).json({ error: "Không thể khởi tạo phòng họp." });
  }
});

router.post("/token", async (req: any, res: any) => {
  const roomName = typeof req.body?.roomName === "string" ? req.body.roomName.trim() : "";
  const inviteToken = req.body?.inviteToken;
  if (!roomNamePattern.test(roomName) || !verifyMeetingInvite(inviteToken, roomName)) {
    return res.status(403).json({ error: "Link mời họp không hợp lệ hoặc đã hết hạn." });
  }

  const livekit = getLiveKitConfig();
  if (!livekit) return res.status(503).json({ error: "Dịch vụ họp LiveKit chưa được cấu hình." });

  try {
    const requestedName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const name = requestedName || "Khách mời";
    const token = await issueParticipantToken(roomName, name, livekit);
    res.json({ success: true, roomName, token, url: livekit.url, name });
  } catch (error) {
    console.error("Unable to issue LiveKit participant token:", error);
    res.status(503).json({ error: "Không thể kết nối phòng họp." });
  }
});

router.get("/cases/:caseId/minutes", auth, (req: any, res: any) => {
  try {
    const caseId = String(req.params.caseId || "").trim();
    const access = getAccessibleCase(req.user, caseId);
    if (access.status) {
      return sendApiError(
        res,
        access.status,
        access.status === 404 ? "CASE_NOT_FOUND" : "FORBIDDEN",
        access.status === 404 ? "Không tìm thấy hồ sơ." : "Bạn không có quyền truy cập hồ sơ này.",
      );
    }

    const pagination = getMinutesPagination(req.query);
    if (!pagination) {
      return sendApiError(res, 422, "VALIDATION_ERROR", "Tham số phân trang không hợp lệ.");
    }

    const data = db.prepare(`
      SELECT m.id, m.case_id AS caseId, m.title, m.source_filename AS sourceFilename,
        m.created_at AS createdAt, COALESCE(u.name, u.username, 'Nhân sự') AS createdBy
      FROM meeting_minutes m
      LEFT JOIN users u ON u.id = m.created_by
      WHERE m.case_id = ?
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ? OFFSET ?
    `).all(caseId, pagination.limit, pagination.offset);
    const count = db.prepare(
      "SELECT COUNT(*) AS totalItems FROM meeting_minutes WHERE case_id = ?",
    ).get(caseId) as { totalItems: number };

    return res.json({
      data,
      pagination: {
        ...pagination,
        totalItems: count.totalItems,
        hasNextPage: pagination.offset + data.length < count.totalItems,
      },
      permissions: { canImport: canEditCase(req.user, access.record) },
    });
  } catch (error) {
    console.error("Unable to list case meeting minutes:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể tải danh sách biên bản.");
  }
});

router.get("/cases/:caseId/minutes/:minutesId", auth, (req: any, res: any) => {
  try {
    const caseId = String(req.params.caseId || "").trim();
    const access = getAccessibleCase(req.user, caseId);
    if (access.status) {
      return sendApiError(
        res,
        access.status,
        access.status === 404 ? "CASE_NOT_FOUND" : "FORBIDDEN",
        access.status === 404 ? "Không tìm thấy hồ sơ." : "Bạn không có quyền truy cập hồ sơ này.",
      );
    }

    const minute = db.prepare(`
      SELECT m.id, m.case_id AS caseId, m.title, m.content,
        m.source_filename AS sourceFilename, m.created_at AS createdAt,
        COALESCE(u.name, u.username, 'Nhân sự') AS createdBy
      FROM meeting_minutes m
      LEFT JOIN users u ON u.id = m.created_by
      WHERE m.id = ? AND m.case_id = ?
    `).get(String(req.params.minutesId || ""), caseId);
    if (!minute) return sendApiError(res, 404, "MINUTES_NOT_FOUND", "Không tìm thấy biên bản.");
    return res.json(minute);
  } catch (error) {
    console.error("Unable to read case meeting minutes:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể tải biên bản.");
  }
});

router.post("/cases/:caseId/minutes", auth, (req: any, res: any) => {
  try {
    const user = req.user || req.session?.user;
    const caseId = String(req.params.caseId || "").trim();
    const access = getAccessibleCase(user, caseId);
    if (access.status) {
      return sendApiError(
        res,
        access.status,
        access.status === 404 ? "CASE_NOT_FOUND" : "FORBIDDEN",
        access.status === 404 ? "Không tìm thấy hồ sơ." : "Bạn không có quyền truy cập hồ sơ này.",
      );
    }
    if (!canEditCase(user, access.record)) {
      return sendApiError(res, 403, "FORBIDDEN", "Bạn không có quyền thêm biên bản vào hồ sơ này.");
    }

    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const content = typeof req.body?.content === "string" ? req.body.content : "";
    const rawFilename = typeof req.body?.sourceFilename === "string" ? req.body.sourceFilename.trim() : "";
    const sourceFilename = rawFilename
      .replace(/[\\/]/g, "_")
      .replace(/[\u0000-\u001f\u007f]/g, "");
    if (!title || title.length > MAX_MINUTES_TITLE_LENGTH || !content.trim()
        || content.includes("\u0000") || sourceFilename.length > 255
        || !/\.(?:md|txt)$/i.test(sourceFilename)
        || Buffer.byteLength(content, "utf8") > MAX_MINUTES_BYTES) {
      return sendApiError(
        res,
        422,
        "VALIDATION_ERROR",
        "Chỉ nhận biên bản .txt hoặc .md, tên tối đa 255 ký tự, tiêu đề tối đa 150 ký tự và nội dung không quá 1 MiB.",
      );
    }

    const userId = Number(user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return sendApiError(res, 401, "UNAUTHENTICATED", "Phiên đăng nhập không hợp lệ.");
    }

    const id = randomUUID();
    const createdAt = new Date().toISOString();
    const insertMinute = db.transaction(() => {
      db.prepare(`
        INSERT INTO meeting_minutes (id, case_id, title, content, source_filename, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, caseId, title, content, sourceFilename, userId, createdAt);
      db.prepare(`
        INSERT INTO audit_logs (id, user, action, entityType, entityId, performedBy, performedAt, time, details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        String(user.name || user.username || userId),
        "IMPORT_MEETING_MINUTES",
        "meeting_minutes",
        id,
        String(user.name || user.username || userId),
        createdAt,
        createdAt,
        JSON.stringify({ caseId }),
      );
    });
    insertMinute();

    return res.status(201).json({
      id,
      caseId,
      title,
      sourceFilename,
      createdAt,
      createdBy: String(user.name || user.username || "Nhân sự"),
    });
  } catch (error) {
    console.error("Unable to import case meeting minutes:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể lưu biên bản.");
  }
});

export default router;