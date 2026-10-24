import { Router, type Request, type RequestHandler, type Response } from "express";
import db from "../../db/database";
import { requireRoles } from "../../middleware/auth";

const retentionMs = 24 * 60 * 60 * 1000;
const cameraDeviceTypes = new Set(["esp32_cam", "camera_tracker", "person_tracker"]);
const acceptedFields = new Set([
  "device_id",
  "track_id",
  "event_type",
  "confidence",
  "center_x",
  "center_y",
  "observed_at",
]);

db.exec(`
  CREATE TABLE IF NOT EXISTS iot_person_track_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    track_id TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('entered', 'moved', 'exited')),
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    center_x REAL CHECK (center_x IS NULL OR (center_x >= 0 AND center_x <= 1)),
    center_y REAL CHECK (center_y IS NULL OR (center_y >= 0 AND center_y <= 1)),
    observed_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_iot_person_track_events_expiry
    ON iot_person_track_events (expires_at);
  CREATE INDEX IF NOT EXISTS idx_iot_person_track_events_device_time
    ON iot_person_track_events (device_id, observed_at DESC);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_iot_person_track_events_device_track
    ON iot_person_track_events (device_id, track_id);
`);

export function cleanupExpiredPersonTracks(now = new Date()): number {
  const result = db.prepare("DELETE FROM iot_person_track_events WHERE expires_at <= ?").run(now.toISOString());
  return result.changes;
}

function isUnitInterval(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function createPersonTrackingRouter(validateDeviceApiKey: RequestHandler): Router {
  const router = Router();

  router.post("/", validateDeviceApiKey, (req: Request, res: Response) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(422).json({ success: false, message: "Dữ liệu tracking không hợp lệ." });
    }
    if (Object.keys(body).some((field) => !acceptedFields.has(field))) {
      return res.status(422).json({ success: false, message: "Payload tracking chỉ được chứa dữ liệu vị trí tạm thời; không nhận danh tính hoặc hình ảnh." });
    }

    const { device_id, track_id, event_type, confidence, center_x, center_y, observed_at } = body;
    if (
      typeof device_id !== "string"
      || typeof track_id !== "string"
      || !/^[A-Za-z0-9._:-]{1,64}$/.test(track_id)
      || !["entered", "moved", "exited"].includes(event_type)
    ) {
      return res.status(422).json({ success: false, message: "Thiếu mã thiết bị, mã track tạm thời hoặc loại sự kiện hợp lệ." });
    }
    if (confidence !== undefined && !isUnitInterval(confidence)) {
      return res.status(422).json({ success: false, message: "Độ tin cậy phải nằm trong khoảng 0 đến 1." });
    }
    const hasCenterX = center_x !== undefined;
    const hasCenterY = center_y !== undefined;
    if (
      hasCenterX !== hasCenterY
      || (hasCenterX && (!isUnitInterval(center_x) || !isUnitInterval(center_y)))
    ) {
      return res.status(422).json({ success: false, message: "Tọa độ tâm phải gồm cả X và Y trong khoảng 0 đến 1." });
    }

    const observedAtMs = observed_at === undefined ? Date.now() : Date.parse(observed_at);
    if (
      typeof observed_at !== "undefined" && typeof observed_at !== "string"
      || !Number.isFinite(observedAtMs)
      || observedAtMs > Date.now() + 5 * 60 * 1000
      || observedAtMs < Date.now() - retentionMs
    ) {
      return res.status(422).json({ success: false, message: "Thời điểm sự kiện không hợp lệ hoặc đã quá hạn." });
    }

    const device = db.prepare("SELECT device_type FROM iot_devices WHERE id = ?").get(device_id) as { device_type: string } | undefined;
    if (!device || !cameraDeviceTypes.has(String(device.device_type).toLowerCase())) {
      return res.status(422).json({ success: false, message: "Chỉ thiết bị camera/tracker đã đăng ký mới được gửi sự kiện tracking." });
    }

    const observedAt = new Date(observedAtMs);
    const expiresAt = new Date(observedAtMs + retentionMs);
    try {
      const saveEvent = db.transaction(() => {
        cleanupExpiredPersonTracks();
        const previousEvent = db.prepare(`
          SELECT id FROM iot_person_track_events WHERE device_id = ? AND track_id = ?
        `).get(device_id, track_id);
        db.prepare(`
          INSERT INTO iot_person_track_events (
            device_id, track_id, event_type, confidence, center_x, center_y, observed_at, expires_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(device_id, track_id) DO UPDATE SET
            event_type = excluded.event_type,
            confidence = excluded.confidence,
            center_x = excluded.center_x,
            center_y = excluded.center_y,
            observed_at = excluded.observed_at,
            expires_at = excluded.expires_at
          WHERE excluded.observed_at >= iot_person_track_events.observed_at
        `).run(
          device_id,
          track_id,
          event_type,
          confidence ?? null,
          hasCenterX ? center_x : null,
          hasCenterY ? center_y : null,
          observedAt.toISOString(),
          expiresAt.toISOString(),
        );
        db.prepare("UPDATE iot_devices SET last_seen = CURRENT_TIMESTAMP, status = 'online' WHERE id = ?").run(device_id);
        const saved = db.prepare(`
          SELECT id, device_id, track_id, event_type, confidence, center_x, center_y, observed_at, expires_at
          FROM iot_person_track_events WHERE device_id = ? AND track_id = ?
        `).get(device_id, track_id);
        if (!saved) throw new Error("The tracking snapshot was not persisted.");
        return { event: saved, created: !previousEvent };
      })();

      return res.status(saveEvent.created ? 201 : 200).json({
        success: true,
        event: saveEvent.event,
      });
    } catch (error) {
      console.error("[IoT] Failed to persist person track event:", error);
      return res.status(500).json({ success: false, message: "Không thể lưu sự kiện tracking." });
    }
  });

  router.get("/", requireRoles("admin", "director", "controller"), (_req: Request, res: Response) => {
    try {
      cleanupExpiredPersonTracks();
      const events = db.prepare(`
        SELECT track.id, track.device_id, device.location, track.track_id, track.event_type,
               track.confidence, track.center_x, track.center_y, track.observed_at, track.expires_at
        FROM iot_person_track_events AS track
        LEFT JOIN iot_devices AS device ON device.id = track.device_id
        WHERE track.expires_at > ?
        ORDER BY track.observed_at DESC, track.id DESC
        LIMIT 100
      `).all(new Date().toISOString());
      return res.json({ success: true, events });
    } catch (error) {
      console.error("[IoT] Failed to read person track events:", error);
      return res.status(500).json({ success: false, message: "Không thể tải dữ liệu tracking." });
    }
  });

  return router;
}
