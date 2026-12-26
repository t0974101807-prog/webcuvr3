import { randomUUID } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { AccessToken } from "livekit-server-sdk";
import db from "../../db/database";
import { auth, checkResourceAccess } from "../../middleware/auth";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { mapRoleToDb } from "../../utils/role";
import { createMeetingInvite, verifyMeetingInvite } from "./meetingCapability";
import { activateDueMeetingAppointments } from "./meetingAppointmentScheduler";
import {
  ADVERSARIAL_REVIEW_CATEGORIES,
  getReviewCandidateGroup,
  getReviewCandidateGroups,
  getReviewRolePair,
  selectReviewAssignment,
} from "./adversarialReview";

const router = Router();
const roomNamePattern = /^[a-zA-Z0-9_-]{6,128}$/;
const MAX_MINUTES_BYTES = 1024 * 1024;
const MAX_MINUTES_TITLE_LENGTH = 150;
const MAX_MEETING_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SPEECH_TEXT_LENGTH = 6000;
const MAX_TTS_PCM_BYTES = 24 * 1024 * 1024;
const MEETING_AUDIO_EXTENSIONS = new Set([
  ".avi", ".flac", ".m4a", ".mkv", ".mov", ".mp3", ".mp4", ".ogg", ".opus", ".wav", ".webm",
]);
const meetingAudioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEETING_AUDIO_BYTES, files: 1, fields: 1, fieldSize: 1000 },
}).single("audio");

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
  const canEditAll = Boolean(permissions?.editAllRecords) || role === "admin";
  if (canEditAll) return true;
  if (!permissions?.editPersonalRecords) return false;

  const userName = String(user?.name || user?.username || "");
  const relatedStaff = Array.isArray(record.relatedStaff) ? record.relatedStaff : [];
  return record.mainAssignee === userName || relatedStaff.includes(userName);
}

function requireMeetingCaseAccess(mode: "read" | "edit") {
  return (req: any, res: any, next: any) => {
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
    if (mode === "edit" && !canEditCase(user, access.record)) {
      return sendApiError(res, 403, "FORBIDDEN", "Bạn không có quyền xử lý nội dung cho hồ sơ này.");
    }
    req.meetingCaseId = caseId;
    req.meetingCaseRecord = access.record;
    next();
  };
}

function uploadMeetingAudio(req: any, res: any, next: any) {
  meetingAudioUpload(req, res, (error: any) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return sendApiError(res, 413, "AUDIO_TOO_LARGE", "Tệp âm thanh không được vượt quá 25 MiB.");
    }
    if (error instanceof multer.MulterError) {
      return sendApiError(res, 422, "INVALID_AUDIO_UPLOAD", "Chỉ nhận một tệp âm thanh hoặc video mỗi lần.");
    }
    console.error("Unable to receive meeting audio:", error);
    return sendApiError(res, 400, "INVALID_AUDIO_UPLOAD", "Không thể nhận tệp âm thanh.");
  });
}

function getVibeVoiceAsrEndpoint(): URL | null {
  const configuredUrl = process.env.VIBEVOICE_ASR_BASE_URL?.trim();
  if (!configuredUrl) return null;
  try {
    const url = new URL(configuredUrl);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/v1/chat/completions`;
    url.search = "";
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function getVibeVoiceTtsEndpoint(text: string): URL | null {
  const configuredUrl = process.env.VIBEVOICE_TTS_WS_URL?.trim();
  if (!configuredUrl) return null;
  try {
    const url = new URL(configuredUrl);
    if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password) return null;
    url.searchParams.set("text", text);
    const voice = process.env.VIBEVOICE_TTS_VOICE?.trim();
    if (voice) url.searchParams.set("voice", voice);
    return url;
  } catch {
    return null;
  }
}

function meetingAudioMimeType(filename: string): string {
  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  const mimeTypes: Record<string, string> = {
    ".avi": "video/x-msvideo",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".mkv": "video/x-matroska",
    ".mov": "video/quicktime",
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
  };
  return mimeTypes[extension] || "application/octet-stream";
}

function createPcmWav(pcm: Buffer, sampleRate: number): Buffer {
  if (pcm.length === 0 || pcm.length % 2 !== 0) {
    throw new Error("VibeVoice returned invalid PCM audio.");
  }
  const wav = Buffer.allocUnsafe(44 + pcm.length);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + pcm.length, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return wav;
}

async function synthesizeVibeVoiceSpeech(endpoint: URL): Promise<Buffer> {
  const sampleRateValue = Number(process.env.VIBEVOICE_TTS_SAMPLE_RATE || 24000);
  const sampleRate = Number.isSafeInteger(sampleRateValue) && sampleRateValue >= 8000 && sampleRateValue <= 96000
    ? sampleRateValue
    : 24000;
  const socket = new WebSocket(endpoint);
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;
    const timeout = setTimeout(() => {
      socket.close();
      const error = new Error("VibeVoice TTS timed out.");
      error.name = "TimeoutError";
      finish(error);
    }, 180_000);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else if (totalBytes === 0) reject(new Error("VibeVoice returned no speech audio."));
      else {
        try {
          resolve(createPcmWav(Buffer.concat(chunks, totalBytes), sampleRate));
        } catch (audioError) {
          reject(audioError instanceof Error ? audioError : new Error("VibeVoice returned invalid speech audio."));
        }
      }
    };

    socket.addEventListener("message", (event) => {
      const data = event.data;
      if (typeof data === "string") {
        try {
          const message = JSON.parse(data);
          if (message?.event === "backend_error" || message?.event === "generation_error") {
            socket.close();
            finish(new Error("VibeVoice could not generate speech."));
          }
        } catch {
          socket.close();
          finish(new Error("VibeVoice returned an invalid status message."));
        }
        return;
      }

      const appendChunk = (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_TTS_PCM_BYTES) {
          socket.close();
          finish(new Error("VibeVoice speech output exceeded the size limit."));
          return;
        }
        chunks.push(chunk);
      };
      if (data instanceof ArrayBuffer) appendChunk(Buffer.from(data));
      else if (ArrayBuffer.isView(data)) {
        appendChunk(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
      } else if (data instanceof Blob) {
        void data.arrayBuffer().then((buffer) => appendChunk(Buffer.from(buffer))).catch(() => {
          socket.close();
          finish(new Error("VibeVoice returned unreadable speech audio."));
        });
      } else {
        socket.close();
        finish(new Error("VibeVoice returned an unsupported audio frame."));
      }
    });
    socket.addEventListener("error", () => finish(new Error("VibeVoice TTS connection failed.")));
    socket.addEventListener("close", () => finish());
  });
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

function getReviewCandidates(excludedUserId: number) {
  return db.prepare(`
    SELECT id, COALESCE(name, username) AS name, role, title AS department,
      COALESCE(account_type, 'INTERNAL') AS accountType
    FROM users
    WHERE id != ? AND COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
      AND (
        locked_until IS NULL
        OR (datetime(locked_until) IS NOT NULL AND datetime(locked_until) <= CURRENT_TIMESTAMP)
      )
    ORDER BY id
  `).all(excludedUserId).map((candidate: any) => ({
    ...candidate,
    group: getReviewCandidateGroup(candidate),
  })) as Array<{ id: number; name: string; role: string; department?: string; group: string; accountType: string }>;
}

function normalizeReviewText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

router.get("/reviews/candidate-groups", auth, (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới được xem nhóm phản biện.");
  }
  const candidates = getReviewCandidates(user.id);
  return res.json({
    groups: getReviewCandidateGroups(candidates),
    candidates,
  });
});

router.post("/reviews/prepare", auth, (req: any, res: any) => {
  const user = getInternalUser(req.user || req.session?.user);
  if (!user || user.accountType !== "INTERNAL") {
    return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới được tạo phiên phản biện.");
  }
  const category = typeof req.body?.category === "string" ? req.body.category.trim() : "";
  const rolePair = getReviewRolePair(category);
  const caseIds = Array.isArray(req.body?.caseIds)
    ? [...new Set(req.body.caseIds.map((id: unknown) => String(id).trim()).filter(Boolean))].slice(0, 100)
    : [];
  const primaryUserId = Number(req.body?.primaryUserId || user.id);
  const supportCount = Number(req.body?.supportCount ?? 1);
  const selectedGroups: string[] = Array.isArray(req.body?.selectedGroups)
    ? Array.from(new Set<string>(req.body.selectedGroups
      .map((group: unknown) => normalizeReviewText(group, 120))
      .filter((group: string): group is string => Boolean(group)))).slice(0, 20)
    : [];
  const sourceType = normalizeReviewText(req.body?.sourceType, 40);
  const sourceId = normalizeReviewText(req.body?.sourceId, 120);
  const title = normalizeReviewText(req.body?.title, MAX_MINUTES_TITLE_LENGTH);
  const dueAt = req.body?.dueAt === null || req.body?.dueAt === undefined
    ? null
    : normalizeReviewText(req.body.dueAt, 40);
  if (
    !rolePair
    || !ADVERSARIAL_REVIEW_CATEGORIES.includes(category as typeof ADVERSARIAL_REVIEW_CATEGORIES[number])
    || caseIds.length === 0
    || !Number.isSafeInteger(primaryUserId)
    || primaryUserId <= 0
    || !Number.isInteger(supportCount)
    || supportCount < 0
    || supportCount > 10
    || !sourceType
    || !sourceId
    || !title
  ) {
    return sendApiError(res, 422, "VALIDATION_ERROR", "Cần lĩnh vực, ít nhất một hồ sơ, người phụ trách, nguồn lịch và thông tin mục tiêu hợp lệ.");
  }
  if (caseIds.some(caseId => !checkResourceAccess(user, "record", String(caseId)))) {
    return sendApiError(res, 403, "FORBIDDEN", "Bạn không có quyền truy cập một hoặc nhiều hồ sơ đã chọn.");
  }
  const owner = db.prepare(`
    SELECT id FROM users WHERE id = ? AND COALESCE(account_type, 'INTERNAL') = 'INTERNAL'
  `).get(primaryUserId);
  if (!owner) return sendApiError(res, 422, "INVALID_OWNER", "Người phụ trách không phải nhân sự nội bộ.");
  const assignment = selectReviewAssignment(
    getReviewCandidates(primaryUserId),
    primaryUserId,
    supportCount,
    Math.random,
    selectedGroups,
  );
  if (!assignment) {
    return sendApiError(res, 409, "NO_REVIEWER_AVAILABLE", "Không còn luật sư hoặc chuyên viên pháp lý nội bộ đủ điều kiện để phản biện.");
  }
  const reviewId = randomUUID();
  const createdAt = new Date().toISOString();
  try {
    db.transaction(() => {
      db.prepare(`
        INSERT INTO adversarial_reviews
          (id, title, category, case_side, opposing_side, primary_user_id, lead_reviewer_id,
           objective, questions, reference_documents, due_at, source_type, source_id, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        reviewId,
        title,
        category,
        rolePair.caseSide,
        rolePair.opposingSide,
        primaryUserId,
        assignment.leadReviewer.id,
        normalizeReviewText(req.body?.objective, 4000),
        normalizeReviewText(req.body?.questions, 4000),
        JSON.stringify(Array.isArray(req.body?.referenceDocuments)
          ? req.body.referenceDocuments.map((item: unknown) => String(item).trim()).filter(Boolean).slice(0, 50)
          : []),
        dueAt,
        sourceType,
        sourceId,
        user.id,
        createdAt,
      );
      const addCase = db.prepare("INSERT INTO adversarial_review_cases (review_id, case_id) VALUES (?, ?)");
      for (const caseId of caseIds) addCase.run(reviewId, caseId);
      const addSupporter = db.prepare("INSERT INTO adversarial_review_supporters (review_id, user_id) VALUES (?, ?)");
      for (const reviewer of assignment.supportReviewers) addSupporter.run(reviewId, reviewer.id);
      db.prepare(`
        INSERT INTO audit_logs (id, user, action, entityType, entityId, performedBy, performedAt, time, result, details)
        VALUES (?, ?, 'CREATE_ADVERSARIAL_REVIEW', 'adversarial_reviews', ?, ?, ?, ?, 'SUCCESS', ?)
      `).run(
        randomUUID(),
        user.name || user.username,
        reviewId,
        user.id,
        createdAt,
        createdAt,
        JSON.stringify({
          category,
          caseIds,
          primaryUserId,
          selectedGroups,
          leadReviewerId: assignment.leadReviewer.id,
          supportReviewerIds: assignment.supportReviewers.map((reviewer) => reviewer.id),
        }),
      );
    })();
    return res.status(201).json({
      id: reviewId,
      status: "DRAFT",
      title,
      category,
      caseIds,
      primaryUserId,
      roles: rolePair,
      selectedGroups,
      leadReviewer: assignment.leadReviewer,
      supportReviewers: assignment.supportReviewers,
      lockedUntilLeaderChange: true,
    });
  } catch (error) {
    console.error("Unable to prepare adversarial review:", error);
    return sendApiError(res, 500, "SERVER_ERROR", "Không thể tạo phiên phản biện.");
  }
});

router.get("/reviews/:reviewId", auth, (req: any, res: any) => {
      const user = getInternalUser(req.user || req.session?.user);
      if (!user || user.accountType !== "INTERNAL") {
        return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới xem được phiên phản biện.");
      }
      const review = db.prepare(`
        SELECT r.*, owner.name AS primaryUserName, lead.name AS leadReviewerName
        FROM adversarial_reviews r
        JOIN users owner ON owner.id = r.primary_user_id
        JOIN users lead ON lead.id = r.lead_reviewer_id
        WHERE r.id = ?
      `).get(String(req.params.reviewId || "")) as Record<string, unknown> | undefined;
      if (!review) return sendApiError(res, 404, "REVIEW_NOT_FOUND", "Không tìm thấy phiên phản biện.");
      const isLeader = ["admin", "director", "deputyDirector", "controller"].includes(mapRoleToDb(user.role));
      const isParticipant = Number(review.primary_user_id) === user.id || Number(review.lead_reviewer_id) === user.id
        || Boolean(db.prepare("SELECT 1 FROM adversarial_review_supporters WHERE review_id = ? AND user_id = ?").get(review.id, user.id));
      if (!isLeader && !isParticipant) return sendApiError(res, 403, "FORBIDDEN", "Bạn không thuộc phiên phản biện này.");
      return res.json({
        ...review,
        referenceDocuments: JSON.parse(String(review.reference_documents || "[]")),
        caseIds: (db.prepare("SELECT case_id AS caseId FROM adversarial_review_cases WHERE review_id = ?").all(review.id) as Array<{ caseId: string }>).map((row) => row.caseId),
        supportReviewers: db.prepare(`
          SELECT u.id, u.name, u.username FROM adversarial_review_supporters s JOIN users u ON u.id = s.user_id
          WHERE s.review_id = ? ORDER BY u.name, u.username
        `).all(review.id),
      });
    });

router.post("/reviews/:reviewId/submit", auth, (req: any, res: any) => {
      const user = getInternalUser(req.user || req.session?.user);
      if (!user || user.accountType !== "INTERNAL") return sendApiError(res, 403, "FORBIDDEN", "Chỉ nhân sự nội bộ mới gửi được phản biện.");
      const reviewId = String(req.params.reviewId || "");
      const review = db.prepare("SELECT primary_user_id, lead_reviewer_id, status FROM adversarial_reviews WHERE id = ?").get(reviewId) as { primary_user_id: number; lead_reviewer_id: number; status: string } | undefined;
      if (!review) return sendApiError(res, 404, "REVIEW_NOT_FOUND", "Không tìm thấy phiên phản biện.");
      const isParticipant = user.id === review.primary_user_id || user.id === review.lead_reviewer_id
        || Boolean(db.prepare("SELECT 1 FROM adversarial_review_supporters WHERE review_id = ? AND user_id = ?").get(reviewId, user.id));
      if (!isParticipant) return sendApiError(res, 403, "FORBIDDEN", "Bạn không thuộc phiên phản biện này.");
      if (review.status !== "DRAFT" && review.status !== "RETURNED") return sendApiError(res, 409, "INVALID_STATUS", "Phiên phản biện không ở trạng thái có thể gửi.");
      const submittedAt = new Date().toISOString();
      db.prepare("UPDATE adversarial_reviews SET status = 'SUBMITTED', submitted_at = ?, leader_decision = ?, leader_feedback = ? WHERE id = ?")
        .run(submittedAt, normalizeReviewText(req.body?.decision, 2000), normalizeReviewText(req.body?.feedback, 4000), reviewId);
      return res.json({ success: true, id: reviewId, status: "SUBMITTED" });
    });

router.post("/reviews/:reviewId/decision", auth, (req: any, res: any) => {
      const user = getInternalUser(req.user || req.session?.user);
      if (!user || !["admin", "director", "deputyDirector", "controller"].includes(mapRoleToDb(user.role))) {
        return sendApiError(res, 403, "FORBIDDEN", "Chỉ lãnh đạo được phê duyệt kết quả phản biện.");
      }
      const decision = req.body?.decision === "APPROVED" ? "APPROVED" : req.body?.decision === "RETURNED" ? "RETURNED" : "";
      const feedback = normalizeReviewText(req.body?.feedback, 4000);
      const reviewId = String(req.params.reviewId || "");
      const review = db.prepare("SELECT status FROM adversarial_reviews WHERE id = ?").get(reviewId) as { status: string } | undefined;
      if (!review) return sendApiError(res, 404, "REVIEW_NOT_FOUND", "Không tìm thấy phiên phản biện.");
      if (!decision || review.status !== "SUBMITTED") return sendApiError(res, 409, "INVALID_DECISION", "Kết quả phải ở trạng thái SUBMITTED và có quyết định hợp lệ.");
      const approvedAt = new Date().toISOString();
      db.prepare(`
        UPDATE adversarial_reviews SET status = ?, approved_at = ?, approved_by = ?, leader_decision = ?, leader_feedback = ?
        WHERE id = ?
      `).run(decision, approvedAt, user.id, decision, feedback, reviewId);
      return res.json({ success: true, id: reviewId, status: decision, approvedBy: user.id });
    });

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

router.post(
  "/cases/:caseId/transcribe",
  auth,
  requireMeetingCaseAccess("edit"),
  uploadMeetingAudio,
  async (req: any, res: any) => {
    const file = req.file as Express.Multer.File | undefined;
    if (!file || file.size === 0) {
      return sendApiError(res, 422, "AUDIO_REQUIRED", "Chọn một tệp âm thanh hoặc video có nội dung.");
    }
    const extension = file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase();
    if (!MEETING_AUDIO_EXTENSIONS.has(extension)) {
      return sendApiError(
        res,
        422,
        "UNSUPPORTED_AUDIO_FORMAT",
        "Định dạng được hỗ trợ: WAV, MP3, M4A, MP4, WebM, OGG, OPUS, FLAC, MOV, MKV hoặc AVI.",
      );
    }

    const endpoint = getVibeVoiceAsrEndpoint();
    if (!endpoint) {
      return sendApiError(
        res,
        503,
        "VIBEVOICE_ASR_NOT_CONFIGURED",
        "Dịch vụ VibeVoice ASR chưa được cấu hình với URL hợp lệ.",
      );
    }

    const hotwords = typeof req.body?.hotwords === "string" ? req.body.hotwords.trim().slice(0, 500) : "";
    const audioUrl = `data:${meetingAudioMimeType(file.originalname)};base64,${file.buffer.toString("base64")}`;
    const prompt = [
      "Transcribe this audio faithfully. Preserve timestamps and speaker IDs when available.",
      "Return only the transcript, with each segment containing Start time, End time, Speaker ID, and Content.",
      hotwords ? `Names and legal terms that may occur: ${hotwords}` : "",
    ].filter(Boolean).join("\n");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10 * 60 * 1000);
    try {
      const apiKey = process.env.VIBEVOICE_ASR_API_KEY?.trim();
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: process.env.VIBEVOICE_ASR_MODEL?.trim() || "vibevoice",
          messages: [
            {
              role: "system",
              content: "You transcribe audio accurately. Do not summarize, translate, or invent speech.",
            },
            {
              role: "user",
              content: [
                { type: "audio_url", audio_url: { url: audioUrl } },
                { type: "text", text: prompt },
              ],
            },
          ],
          max_tokens: 32768,
          temperature: 0,
          stream: false,
          top_p: 1,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        console.error("VibeVoice ASR returned HTTP status:", response.status);
        return sendApiError(res, 502, "VIBEVOICE_ASR_FAILED", "Dịch vụ VibeVoice không thể phiên âm tệp này.");
      }

      const result = await response.json() as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      const rawContent = result.choices?.[0]?.message?.content;
      const transcript = typeof rawContent === "string"
        ? rawContent.trim()
        : Array.isArray(rawContent)
          ? rawContent
            .filter((part): part is { text: string } => Boolean(part && typeof part === "object" && "text" in part && typeof part.text === "string"))
            .map(part => part.text)
            .join("\n")
            .trim()
          : "";
      if (!transcript) {
        return sendApiError(res, 502, "VIBEVOICE_EMPTY_TRANSCRIPT", "Dịch vụ VibeVoice không trả về nội dung phiên âm.");
      }
      if (transcript.includes("\u0000")) {
        return sendApiError(res, 502, "VIBEVOICE_INVALID_TRANSCRIPT", "Dịch vụ VibeVoice trả về nội dung phiên âm không hợp lệ.");
      }
      if (Buffer.byteLength(transcript, "utf8") > MAX_MINUTES_BYTES) {
        return sendApiError(res, 422, "TRANSCRIPT_TOO_LARGE", "Bản phiên âm vượt quá giới hạn lưu biên bản 1 MiB.");
      }
      return res.json({ transcript });
    } catch (error) {
      if (controller.signal.aborted) {
        return sendApiError(res, 504, "VIBEVOICE_ASR_TIMEOUT", "Yêu cầu phiên âm hết thời gian chờ.");
      }
      console.error("VibeVoice ASR request failed:", error);
      return sendApiError(res, 502, "VIBEVOICE_ASR_UNAVAILABLE", "Không thể kết nối dịch vụ VibeVoice ASR.");
    } finally {
      clearTimeout(timeout);
    }
  },
);

router.post(
  "/cases/:caseId/speech",
  auth,
  requireMeetingCaseAccess("read"),
  async (req: any, res: any) => {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > MAX_SPEECH_TEXT_LENGTH || text.includes("\u0000")) {
      return sendApiError(
        res,
        422,
        "INVALID_SPEECH_TEXT",
        `Nội dung đọc phải có từ 1 đến ${MAX_SPEECH_TEXT_LENGTH} ký tự.`,
      );
    }
    const endpoint = getVibeVoiceTtsEndpoint(text);
    if (!endpoint) {
      return sendApiError(
        res,
        503,
        "VIBEVOICE_TTS_NOT_CONFIGURED",
        "Dịch vụ VibeVoice TTS chưa được cấu hình với WebSocket URL hợp lệ.",
      );
    }

    try {
      const wav = await synthesizeVibeVoiceSpeech(endpoint);
      res.set({
        "Cache-Control": "no-store",
        "Content-Disposition": 'inline; filename="meeting-transcript.wav"',
        "Content-Type": "audio/wav",
        "X-Content-Type-Options": "nosniff",
      });
      return res.send(wav);
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return sendApiError(res, 504, "VIBEVOICE_TTS_TIMEOUT", "Yêu cầu tạo giọng đọc hết thời gian chờ.");
      }
      console.error(
        "VibeVoice TTS request failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
      return sendApiError(res, 502, "VIBEVOICE_TTS_FAILED", "Không thể tạo giọng đọc từ dịch vụ VibeVoice.");
    }
  },
);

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