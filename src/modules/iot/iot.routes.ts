import { Router, Request, Response, NextFunction } from "express";
import { randomBytes } from "node:crypto";
import db from "../../db/database";
import { auth, getAccountType, requireRoles } from "../../middleware/auth";
import { checkMcpPermission, executeMcpTool, mcpToolsRegistry } from "./mcp.server";
import { ATTENDANCE_DEVICE_TYPE_SET } from "./attendanceDeviceTypes";
import { normalizeTelemetryPayload } from "./telemetryPayload";
import { hashDeviceApiKey, verifyDeviceApiKey } from "./deviceApiKey";
import { createPersonTrackingRouter } from "./personTracking.routes";
import { mqttTransport, MqttTransportError } from "./mqttTransport";
import { requireInternalAccountAccess, requireInternalRoleAccess, requireAuditLogAccess } from "../cases/auditLogAccess";
import { requireSystemMonitorAccess } from "../system/systemAccess";
import { config } from "../../config/env";

const router = Router();

// Middleware to authenticate physical IoT hardware via custom API Key
const validateDeviceApiKey = (req: Request, res: Response, next: NextFunction) => {
  const deviceId = req.body?.device_id;
  const headerKey = req.headers["x-api-key"];
  const apiKey = typeof headerKey === "string" ? headerKey : typeof req.body?.api_key === "string" ? req.body.api_key : "";

  if (!deviceId || typeof deviceId !== "string") {
    return res.status(400).json({ success: false, message: "Thiếu device_id" });
  }

  try {
    const device = db.prepare("SELECT api_key FROM iot_devices WHERE id = ?").get(deviceId) as { api_key: string | null } | undefined;
    if (!device) {
      return res.status(404).json({ success: false, message: "Thiết bị chưa được đăng ký trong hệ thống" });
    }

    const verification = apiKey && device.api_key ? verifyDeviceApiKey(apiKey, device.api_key) : { valid: false, needsUpgrade: false };
    if (!verification.valid) {
      return res.status(401).json({ success: false, message: "Xác thực thiết bị thất bại: API Key không đúng hoặc bị từ chối" });
    }

    if (verification.needsUpgrade) {
      db.prepare("UPDATE iot_devices SET api_key = ? WHERE id = ?").run(hashDeviceApiKey(apiKey), deviceId);
    }

    next();
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const validateAttendanceDevice = (req: Request, res: Response, next: NextFunction) => {
  try {
    const device = db.prepare("SELECT device_type FROM iot_devices WHERE id = ?")
      .get(req.body.device_id) as { device_type: string } | undefined;
    if (!device || !ATTENDANCE_DEVICE_TYPE_SET.has(device.device_type)) {
      return res.status(403).json({
        success: false,
        message: "Thiết bị chưa được đăng ký với quyền chấm công.",
      });
    }
    return next();
  } catch (error) {
    console.error("[IoT] Failed to verify attendance device role:", error);
    return res.status(500).json({ success: false, message: "Không thể xác minh quyền chấm công của thiết bị." });
  }
};

// Ensure iot tables exist
db.exec(`
  CREATE TABLE IF NOT EXISTS iot_devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mac_address TEXT,
    ip_address TEXT,
    location TEXT,
    device_type TEXT NOT NULL, -- 'esp32_cam', 'weather_station', 'rfid_reader', 'led_display'
    status TEXT DEFAULT 'offline', -- 'online', 'offline', 'warning'
    last_seen DATETIME,
    api_key TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS iot_telemetry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    temperature REAL,
    humidity REAL,
    air_quality INTEGER,
    pressure REAL,
    weather_condition TEXT,
    raw_payload TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS iot_attendance_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    employee_id TEXT,
    employee_name TEXT,
    method TEXT DEFAULT 'face_id', -- 'face_id', 'rfid', 'fingerprint'
    confidence REAL,
    snapshot_url TEXT,
    status TEXT DEFAULT 'success',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS iot_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    triggerDevice TEXT NOT NULL,
    triggerParam TEXT NOT NULL,
    operator TEXT NOT NULL,
    triggerValue TEXT NOT NULL,
    actionDevice TEXT NOT NULL,
    actionCommand TEXT NOT NULL,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS iot_rule_state (
    rule_id TEXT PRIMARY KEY,
    last_value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS iot_alerts (
    id TEXT PRIMARY KEY,
    time TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    severity TEXT NOT NULL, -- 'critical', 'warning', 'info', 'resolved'
    status TEXT NOT NULL, -- 'active', 'muted', 'resolved'
    details TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

router.use("/person-tracks", createPersonTrackingRouter(validateDeviceApiKey));

// Evaluate rules engine on the backend
const evaluateRules = (deviceId: string, triggerParam: string, value: any) => {
  try {
    const rules = db.prepare("SELECT * FROM iot_rules WHERE triggerDevice = ? AND triggerParam = ? AND active = 1").all(deviceId, triggerParam) as any[];
    for (const rule of rules) {
      let triggered = false;
      const valNum = parseFloat(value);
      const trigNum = parseFloat(rule.triggerValue);
      const currentValue = String(value ?? "");
      const previous = db.prepare("SELECT last_value FROM iot_rule_state WHERE rule_id = ?").get(rule.id) as { last_value: string } | undefined;

      if (rule.operator === "=") {
        triggered = Number.isFinite(valNum) && Number.isFinite(trigNum)
          ? valNum === trigNum
          : currentValue === String(rule.triggerValue ?? "");
      } else if (rule.operator === ">" && !isNaN(valNum) && !isNaN(trigNum)) {
        triggered = valNum > trigNum;
      } else if (rule.operator === "<" && !isNaN(valNum) && !isNaN(trigNum)) {
        triggered = valNum < trigNum;
      } else if (rule.operator === "changes") {
        triggered = previous !== undefined && previous.last_value !== currentValue;
      }

      db.prepare(`
        INSERT INTO iot_rule_state (rule_id, last_value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(rule_id) DO UPDATE SET last_value = excluded.last_value, updated_at = CURRENT_TIMESTAMP
      `).run(rule.id, currentValue);

      if (triggered) {
        const alertId = `EXEC-${rule.id}`;
        const existingAlert = db.prepare("SELECT status FROM iot_alerts WHERE id = ?").get(alertId) as { status: string } | undefined;
        if (existingAlert?.status === "active") continue;
        const timeStr = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
        const details = `Thiết bị ${rule.triggerDevice} khớp điều kiện. Chưa gửi [${rule.actionCommand}] tới ${rule.actionDevice} vì chưa cấu hình kênh điều khiển thiết bị.`;
        
        db.prepare(`
          INSERT INTO iot_alerts (id, time, title, location, severity, status, details)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET time=excluded.time, title=excluded.title, location=excluded.location,
            severity=excluded.severity, status=excluded.status, details=excluded.details, created_at=CURRENT_TIMESTAMP
        `).run(
          alertId,
          timeStr,
          `[AUTOMATION PENDING] ${rule.name}`,
          rule.actionDevice,
          "warning",
          "active",
          details
        );
      }
    }
  } catch (err) {
    console.error("Error evaluating rules:", err);
  }
};

// 1. Get all registered IoT Devices
router.get("/devices", requireSystemMonitorAccess, (req: Request, res: Response) => {
  try {
    db.prepare(`
      UPDATE iot_devices
      SET status = 'offline'
      WHERE last_seen IS NULL OR datetime(last_seen) < datetime('now', '-5 minutes')
    `).run();
    const devices = db.prepare(`
      SELECT id, name, mac_address, ip_address, location, device_type, status, last_seen, created_at
      FROM iot_devices
      ORDER BY last_seen DESC
    `).all();
    res.json({ success: true, devices });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Physical devices should call this endpoint periodically so the UI reflects connectivity,
// even when there is no telemetry or attendance event to send.
router.post("/heartbeat", validateDeviceApiKey, (req: Request, res: Response) => {
  try {
    const { device_id, status = "online", firmware_version, ip_address, wifi_status, mqtt_status, rssi, cpu_usage, memory_usage, uptime } = req.body;
    db.prepare(`
      UPDATE iot_devices
      SET status = ?, last_seen = CURRENT_TIMESTAMP,
          ip_address = COALESCE(NULLIF(?, ''), ip_address),
          firmware = COALESCE(NULLIF(?, ''), firmware),
          wifi_status = COALESCE(NULLIF(?, ''), wifi_status),
          mqtt_status = COALESCE(NULLIF(?, ''), mqtt_status),
          rssi = COALESCE(?, rssi),
          cpu_usage = COALESCE(?, cpu_usage),
          memory_usage = COALESCE(?, memory_usage),
          uptime = COALESCE(?, uptime)
      WHERE id = ?
    `).run(
      status === "offline" ? "offline" : "online",
      typeof ip_address === "string" ? ip_address : "",
      typeof firmware_version === "string" ? firmware_version : "",
      typeof wifi_status === "string" ? wifi_status : "",
      typeof mqtt_status === "string" ? mqtt_status : "",
      Number.isFinite(rssi) ? rssi : null,
      Number.isFinite(cpu_usage) ? cpu_usage : null,
      Number.isFinite(memory_usage) ? memory_usage : null,
      Number.isFinite(uptime) ? uptime : null,
      device_id
    );

    res.json({
      success: true,
      device_id,
      status: status === "offline" ? "offline" : "online",
      firmware_version: firmware_version || null,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Register or update a device
router.post("/devices", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id, name, mac_address, ip_address, location, device_type, api_key } = req.body;
    if (!id || !name) {
      return res.status(400).json({ success: false, message: "Thiếu id hoặc tên thiết bị" });
    }

    const existing = db.prepare("SELECT api_key FROM iot_devices WHERE id = ?").get(id) as { api_key: string | null } | undefined;
    const suppliedApiKey = typeof api_key === "string" ? api_key.trim() : "";
    if (suppliedApiKey && suppliedApiKey.length < 32) {
      return res.status(400).json({ success: false, message: "API key thiết bị phải có ít nhất 32 ký tự." });
    }
    const generatedApiKey = suppliedApiKey || (existing ? "" : randomBytes(32).toString("base64url"));
    const storedApiKey = generatedApiKey
      ? hashDeviceApiKey(generatedApiKey)
      : existing?.api_key?.startsWith("sha256:")
        ? existing.api_key
        : existing?.api_key
          ? hashDeviceApiKey(existing.api_key)
          : hashDeviceApiKey(randomBytes(32).toString("base64url"));

    db.prepare(`
      INSERT INTO iot_devices (id, name, mac_address, ip_address, location, device_type, api_key, status, last_seen)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'offline', NULL)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        mac_address=excluded.mac_address,
        ip_address=excluded.ip_address,
        location=excluded.location,
        device_type=excluded.device_type,
        api_key=excluded.api_key,
        status='offline',
        last_seen=NULL
    `).run(id, name, mac_address || '', ip_address || '', location || 'Chưa định vị', device_type || 'arduino_generic', storedApiKey);

    res.json({
      success: true,
      message: "Đăng ký thiết bị IoT thành công",
      id,
      ...(generatedApiKey ? { api_key: generatedApiKey } : {})
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete a device
router.delete("/devices/:id", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    db.prepare("DELETE FROM iot_devices WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xóa thiết bị thành công" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Receive Telemetry Payload from Arduino / ESP32 (Weather / Sensors)
router.post("/telemetry", validateDeviceApiKey, (req: Request, res: Response) => {
  try {
    const validation = normalizeTelemetryPayload(req.body);
    if ("message" in validation) {
      return res.status(400).json({ success: false, message: validation.message });
    }
    const payload = validation.data;

    for (const reading of payload.gpio || []) {
      const configuredPin = db.prepare("SELECT readable FROM device_gpio WHERE device_id = ? AND pin = ?")
        .get(payload.device_id, reading.pin) as { readable: number } | undefined;
      if (!configuredPin || configuredPin.readable !== 1) {
        return res.status(400).json({ success: false, message: `GPIO ${reading.pin} chưa được cấu hình là đầu vào đọc được.` });
      }
    }

    const saveTelemetry = db.transaction(() => {
      db.prepare(`
      INSERT INTO iot_telemetry (device_id, temperature, humidity, air_quality, pressure, weather_condition, raw_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        payload.device_id,
        payload.temperature ?? null,
        payload.humidity ?? null,
        payload.air_quality ?? null,
        payload.pressure ?? null,
        payload.weather_condition ?? null,
        JSON.stringify(req.body)
      );

      const updateGpio = db.prepare("UPDATE device_gpio SET current_value = ? WHERE device_id = ? AND pin = ?");
      for (const reading of payload.gpio || []) {
        updateGpio.run(String(reading.value), payload.device_id, reading.pin);
      }
      const updateSensorValue = db.prepare(`
        UPDATE device_gpio SET current_value = ?
        WHERE device_id = ? AND LOWER(type) = LOWER(?) AND readable = 1
      `);
      const sensorFields = [
        ["temperature", payload.temperature],
        ["humidity", payload.humidity],
        ["air_quality", payload.air_quality],
        ["pressure", payload.pressure],
      ] as const;
      for (const [sensorType, value] of sensorFields) {
        if (value !== undefined) updateSensorValue.run(String(value), payload.device_id, sensorType);
      }

      db.prepare("UPDATE iot_devices SET last_seen = CURRENT_TIMESTAMP, status = 'online' WHERE id = ?")
        .run(payload.device_id);
    });
    saveTelemetry();

    if (payload.temperature !== undefined && payload.temperature > 35) {
      const timeStr = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
      const countHighAlerts = db.prepare("SELECT COUNT(*) as cnt FROM iot_alerts WHERE id = 'AL-SERVER-TEMP-HIGH' AND status = 'active'").get() as { cnt: number };
      if (countHighAlerts.cnt === 0) {
        db.prepare(`
          INSERT INTO iot_alerts (id, time, title, location, severity, status, details)
          VALUES ('AL-SERVER-TEMP-HIGH', ?, 'Cảnh báo quá nhiệt', ?, 'critical', 'active', ?)
        `).run(
          timeStr,
          payload.device_id,
          `Telemetry nhận từ thiết bị ${payload.device_id}: nhiệt độ vượt ngưỡng báo động (${payload.temperature}°C).`
        );
      }
    }

    if (payload.temperature !== undefined) {
      evaluateRules(payload.device_id, "temperature", payload.temperature);
    }
    if (payload.humidity !== undefined) {
      evaluateRules(payload.device_id, "humidity", payload.humidity);
    }

    res.json({ success: true, device_id: payload.device_id, received_at: new Date().toISOString(), gpio_readings: payload.gpio?.length || 0 });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Get Latest Weather & Telemetry Data
router.get("/weather", requireSystemMonitorAccess, (req: Request, res: Response) => {
  try {
    const latest = db.prepare("SELECT * FROM iot_telemetry ORDER BY id DESC LIMIT 1").get() as { created_at?: string } | undefined;
    const createdAt = latest?.created_at ? new Date(latest.created_at).getTime() : 0;
    const fresh = createdAt > 0 && Date.now() - createdAt < 5 * 60 * 1000;
    res.json({ success: true, weather: fresh ? latest : null, last_seen: latest?.created_at || null, stale: Boolean(latest) && !fresh });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Receive Attendance Event from ESP32-CAM / FaceID / RFID Arduino
router.post("/attendance", validateDeviceApiKey, validateAttendanceDevice, auth, (req: Request & { user?: { id?: number } }, res: Response) => {
  try {
    const { device_id, employee_id, method, confidence, snapshot_url } = req.body;

    if (method !== undefined && !["face_id", "rfid", "fingerprint"].includes(method)) {
      return res.status(400).json({ success: false, message: "Phương thức chấm công không hợp lệ." });
    }
    if (confidence !== undefined && (!Number.isFinite(confidence) || confidence < 0 || confidence > 100)) {
      return res.status(400).json({ success: false, message: "Confidence phải nằm trong khoảng từ 0 đến 100." });
    }
    if (snapshot_url !== undefined && snapshot_url !== null && (typeof snapshot_url !== "string" || snapshot_url.length > 2048)) {
      return res.status(400).json({ success: false, message: "snapshot_url không hợp lệ." });
    }

    const eventTime = new Date();
    const attendanceDate = eventTime.toISOString().split("T")[0];
    const attendanceTime = eventTime.toTimeString().slice(0, 5);
    const authenticatedUserId = Number(req.user?.id);
    if (!Number.isSafeInteger(authenticatedUserId) || authenticatedUserId <= 0) {
      return res.status(401).json({ success: false, message: "Phiên nhân viên không hợp lệ." });
    }
    const employee = db.prepare(`
      SELECT id, staff_code, name, account_type, role FROM users WHERE id = ?
    `).get(authenticatedUserId) as any;
    if (!employee || getAccountType(employee) !== "INTERNAL") {
      return res.status(403).json({ success: false, message: "Chỉ phiên của nhân viên nội bộ mới được ghi nhận chấm công." });
    }
    if (employee_id !== undefined) {
      if (typeof employee_id !== "string" && typeof employee_id !== "number") {
        return res.status(400).json({ success: false, message: "Mã nhân viên không hợp lệ." });
      }
      const suppliedEmployeeId = String(employee_id);
      if (suppliedEmployeeId !== String(employee.id) && suppliedEmployeeId !== String(employee.staff_code || "")) {
        return res.status(403).json({ success: false, message: "Không thể ghi nhận chấm công thay cho nhân viên khác." });
      }
    }
    const resolvedEmployeeId = String(employee.id);
    const resolvedEmployeeName = String(employee.name);
    const attendanceMethod = method || "face_id";

    db.transaction(() => {
      db.prepare(`
        INSERT INTO iot_attendance_events (device_id, employee_id, employee_name, method, confidence, snapshot_url)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        device_id,
        resolvedEmployeeId,
        resolvedEmployeeName,
        attendanceMethod,
        confidence ?? null,
        snapshot_url || null
      );

      const existingAttendance = db.prepare(
        "SELECT * FROM hr_attendance WHERE employee_id = ? AND date = ?"
      ).get(resolvedEmployeeId, attendanceDate) as any;

      if (!existingAttendance) {
        const lateMinutes = attendanceTime > "08:00"
          ? Math.max(0, Math.round((Date.parse(`1970-01-01T${attendanceTime}:00`) - Date.parse("1970-01-01T08:00:00")) / 60000))
          : 0;
        db.prepare(`
          INSERT INTO hr_attendance (
            id, employee_id, date, check_in, working_hours, late_minutes,
            device_id, attendance_method, status, ai_warning
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `ATT-IOT-${Date.now()}`,
          resolvedEmployeeId,
          attendanceDate,
          attendanceTime,
          0,
          lateMinutes,
          device_id,
          method || "IoT",
          "Present",
          ""
        );
      } else if (!existingAttendance.check_out) {
        const inMs = Date.parse(`1970-01-01T${existingAttendance.check_in}:00`);
        const outMs = Date.parse(`1970-01-01T${attendanceTime}:00`);
        const workingHours = Math.max(0, Math.round(((outMs - inMs) / 3600000) * 10) / 10);
        const earlyLeave = attendanceTime < "17:00"
          ? Math.max(0, Math.round((Date.parse("1970-01-01T17:00:00") - outMs) / 60000))
          : 0;
        db.prepare(`
          UPDATE hr_attendance
          SET check_out = ?, working_hours = ?, early_leave = ?, device_id = ?, attendance_method = ?
          WHERE id = ?
        `).run(
          attendanceTime,
          workingHours,
          earlyLeave,
          device_id,
          method || "IoT",
          existingAttendance.id
        );
      }

      db.prepare("UPDATE iot_devices SET last_seen = CURRENT_TIMESTAMP, status = 'online' WHERE id = ?").run(device_id);
    })();

    // Trigger automation rules evaluation for occupancy and access
    evaluateRules(device_id, "access", "authorized");
    evaluateRules(device_id, "occupancy", "1");

    res.json({
      success: true,
      message: `Đã ghi nhận chấm công thành công cho [${resolvedEmployeeName}] từ thiết bị ${device_id}`,
      timestamp: eventTime.toISOString(),
      employee_id: resolvedEmployeeId,
      employee_name: resolvedEmployeeName,
      hr_attendance_synced: true
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Get Attendance Events log
router.get(
  "/attendance-events",
  requireInternalRoleAccess("admin", "director", "deputyDirector", "controller", "accountant", "prosecutor", "hr_admin"),
  (req: Request, res: Response) => {
  try {
    const events = db.prepare("SELECT * FROM iot_attendance_events ORDER BY id DESC LIMIT 50").all();
    res.json({ success: true, events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
  }
);

// 7. Get Automation Rules
router.get("/rules", requireSystemMonitorAccess, (req: Request, res: Response) => {
  try {
    const rules = db.prepare("SELECT * FROM iot_rules").all();
    const mapped = rules.map((r: any) => ({ ...r, active: !!r.active }));
    res.json({ success: true, rules: mapped });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Create or Update Rule
router.post("/rules", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id, name, triggerDevice, triggerParam, operator, triggerValue, actionDevice, actionCommand, active } = req.body;
    if (!id || !name || !triggerDevice || !triggerParam || triggerValue === undefined || !actionDevice || !actionCommand) {
      return res.status(400).json({ success: false, message: "Thiếu thông tin điều kiện hoặc hành động của kịch bản." });
    }
    if (![">", "<", "=", "changes"].includes(operator)) {
      return res.status(400).json({ success: false, message: "Phép so sánh không hợp lệ." });
    }
    const registeredDevices = db.prepare("SELECT id FROM iot_devices WHERE id IN (?, ?)").all(triggerDevice, actionDevice) as { id: string }[];
    if (!registeredDevices.some(device => device.id === triggerDevice) || !registeredDevices.some(device => device.id === actionDevice)) {
      return res.status(400).json({ success: false, message: "Thiết bị nguồn và chấp hành phải được đăng ký trước." });
    }
    db.prepare(`
      INSERT INTO iot_rules (id, name, triggerDevice, triggerParam, operator, triggerValue, actionDevice, actionCommand, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        triggerDevice=excluded.triggerDevice,
        triggerParam=excluded.triggerParam,
        operator=excluded.operator,
        triggerValue=excluded.triggerValue,
        actionDevice=excluded.actionDevice,
        actionCommand=excluded.actionCommand,
        active=excluded.active
    `).run(id, name, triggerDevice, triggerParam, operator, triggerValue, actionDevice, actionCommand, active === undefined ? 1 : (active ? 1 : 0));
    res.json({ success: true, message: "Đã lưu kịch bản tự động thành công", id });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Toggle Rule Active
router.post("/rules/:id/toggle", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const rule = db.prepare("SELECT active FROM iot_rules WHERE id = ?").get(id) as { active: number } | undefined;
    if (!rule) {
      return res.status(404).json({ success: false, message: "Không tìm thấy kịch bản" });
    }
    const newActive = rule.active ? 0 : 1;
    db.prepare("UPDATE iot_rules SET active = ? WHERE id = ?").run(newActive, id);
    res.json({ success: true, message: "Đã chuyển trạng thái kịch bản", active: !!newActive });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Delete Rule
router.delete("/rules/:id", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    db.prepare("DELETE FROM iot_rules WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xóa kịch bản thành công" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 11. Get System Alerts
router.get("/alerts", requireSystemMonitorAccess, (req: Request, res: Response) => {
  try {
    const alerts = db.prepare("SELECT * FROM iot_alerts ORDER BY created_at DESC").all();
    res.json({ success: true, alerts });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 12. Resolve Alert
router.post("/alerts/:id/resolve", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    db.prepare("UPDATE iot_alerts SET status = 'resolved', severity = 'resolved' WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xử lý cảnh báo thành công" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 13. Mute Alert
router.post("/alerts/:id/mute", requireRoles("admin", "director"), (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    db.prepare("UPDATE iot_alerts SET status = 'muted' WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã tắt tiếng cảnh báo thành công" });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// The current device contract supports only explicitly mapped relay commands.
router.get("/mqtt/status", requireSystemMonitorAccess, (_req: Request, res: Response) => {
  res.json({ success: true, mqtt: mqttTransport.getStatus() });
});

router.post("/devices/:id/action", requireRoles("admin", "director", "controller"), async (req: Request, res: Response) => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id : undefined;
    if (!id) return res.status(400).json({ success: false, message: "Thiếu mã thiết bị." });
    const { action } = req.body;
    if (typeof action !== "string" || !action.trim()) {
      return res.status(400).json({ success: false, message: "Thiếu loại hành động" });
    }

    const device = db.prepare("SELECT id FROM iot_devices WHERE id = ?").get(id) as { id: string } | undefined;
    if (!device) return res.status(404).json({ success: false, message: "Không tìm thấy thiết bị." });

    const normalizedAction = action.trim().toUpperCase();
    const relayAction = normalizedAction.match(/^RELAY_(ON|OFF)_(0|[1-9]\d{0,2})$/);
    if (!relayAction) {
      return res.status(422).json({
        success: false,
        status: "UNSUPPORTED_DEVICE_ACTION",
        message: "Giao thức hiện chỉ hỗ trợ RELAY_ON_<pin> và RELAY_OFF_<pin>; Reset/OTA chưa được hỗ trợ."
      });
    }

    const pin = Number(relayAction[2]);
    const pinConfig = db.prepare("SELECT writable, type FROM device_gpio WHERE device_id = ? AND pin = ?")
      .get(id, pin) as { writable: number; type: string } | undefined;
    if (!pinConfig) return res.status(404).json({ success: false, message: `GPIO ${pin} chưa được cấu hình cho thiết bị.` });
    if (pinConfig.writable !== 1) return res.status(422).json({ success: false, message: `GPIO ${pin} là chân chỉ đọc.` });
    if (pinConfig.type.toLowerCase() !== "relay") {
      return res.status(422).json({ success: false, message: `GPIO ${pin} chưa được cấu hình là relay.` });
    }

    const acknowledgement = await mqttTransport.sendDeviceCommand({
      deviceId: id,
      action: "RELAY_SET",
      payload: { pin, state: relayAction[1] }
    });

    if (acknowledgement.status === "completed") {
      const acknowledgedState = acknowledgement.result?.state;
      if (acknowledgedState !== relayAction[1]) {
        return res.status(502).json({
          success: false,
          status: "COMMAND_ACK_STATE_MISMATCH",
          message: "Thiết bị đã xác nhận hoàn tất nhưng trạng thái relay trong ACK không khớp; trạng thái lưu chưa được cập nhật.",
          commandId: acknowledgement.commandId
        });
      }
      db.prepare("UPDATE device_gpio SET current_value = ? WHERE device_id = ? AND pin = ?")
        .run(acknowledgedState, id, pin);
    }

    if (acknowledgement.status === "failed") {
      return res.status(502).json({
        success: false,
        status: "DEVICE_COMMAND_FAILED",
        message: acknowledgement.message || "Thiết bị từ chối hoặc không thể hoàn tất lệnh.",
        commandId: acknowledgement.commandId
      });
    }

    return res.status(200).json({
      success: true,
      status: "COMMAND_COMPLETED",
      commandId: acknowledgement.commandId,
      deviceId: acknowledgement.deviceId,
      acknowledgement
    });
  } catch (err: any) {
    if (err instanceof MqttTransportError) {
      const statusCode = err.code === "MQTT_NOT_CONFIGURED" ? 501 :
        err.code === "MQTT_COMMAND_TIMEOUT" || err.code === "MQTT_COMMAND_OUTCOME_UNKNOWN" ? 504 :
        err.code === "MQTT_UNAVAILABLE" ? 503 :
        err.code === "MQTT_INVALID_COMMAND" ? 422 : 502;
      const status = err.code === "MQTT_NOT_CONFIGURED" ? "COMMAND_TRANSPORT_NOT_CONFIGURED" :
        err.code === "MQTT_COMMAND_TIMEOUT" || err.code === "MQTT_COMMAND_OUTCOME_UNKNOWN" ? "COMMAND_OUTCOME_UNKNOWN" : err.code;
      return res.status(statusCode).json({ success: false, status, message: err.message });
    }
    console.error("[IoT] Device command failed:", err);
    return res.status(500).json({ success: false, message: "Không thể xử lý lệnh thiết bị." });
  }
});

// ================= MCP SERVER API ENDPOINTS =================

router.get("/simulation-status", requireInternalRoleAccess("admin", "director"), (_req: Request, res: Response) => {
  res.json({
    success: true,
    enabled: config.APP_MODE === "simulation",
    appMode: config.APP_MODE,
  });
});

// 15. List all available MCP Tools
router.get("/mcp/tools", requireInternalAccountAccess, (req: Request, res: Response) => {
  try {
    const actor = (req as any).currentInternalUser;
    if (!actor?.role) return res.status(401).json({ success: false, error: "Authentication required." });
    const tools = Object.values(mcpToolsRegistry).filter((tool) => checkMcpPermission(actor.role, tool.requiredPermission)).map(t => ({
      name: t.name,
      description: t.description,
      category: t.category,
      requiredPermission: t.requiredPermission,
      dangerous: !!t.dangerous,
      parameters: t.parameters
    }));
    res.json({ success: true, tools });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 16. Execute an MCP Tool
router.post("/mcp/execute", requireInternalAccountAccess, async (req: Request, res: Response) => {
  try {
    const actor = (req as any).currentInternalUser;
    if (!actor?.role) return res.status(401).json({ success: false, error: "Authentication required." });
    const { toolName, args } = req.body;
    if (!toolName) {
      return res.status(400).json({ success: false, message: "Thiếu tên công cụ MCP (toolName)" });
    }

    const user = {
      email: actor.email || actor.username || String(actor.id || "authenticated-user"),
      role: actor.role
    };

    const result = await executeMcpTool(toolName, args || {}, user);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 17. View recent MCP Audit Logs
router.get("/mcp/audit-logs", requireAuditLogAccess, (req: Request, res: Response) => {
  try {
    const logs = db.prepare("SELECT * FROM mcp_audit_logs ORDER BY id DESC LIMIT 100").all();
    res.json({ success: true, logs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 18. View device-specific logs
router.get("/mcp/device-logs/:device_id", requireInternalRoleAccess("admin", "director", "controller"), (req: Request, res: Response) => {
  try {
    const { device_id } = req.params;
    const logs = db.prepare("SELECT * FROM device_logs WHERE device_id = ? ORDER BY id DESC LIMIT 100").all(device_id);
    res.json({ success: true, logs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 19. Get active MCP Permissions mapping
router.get("/mcp/permissions", requireInternalRoleAccess("admin", "director", "controller"), (req: Request, res: Response) => {
  try {
    const perms = db.prepare("SELECT * FROM mcp_permissions").all();
    res.json({ success: true, permissions: perms });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
