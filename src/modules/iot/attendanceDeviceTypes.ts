export const ATTENDANCE_DEVICE_TYPES = [
  "esp32_cam",
  "rfid_reader",
  "fingerprint",
  "face_id",
  "attendance_terminal",
] as const;

export const ATTENDANCE_DEVICE_TYPE_SET: ReadonlySet<string> = new Set(ATTENDANCE_DEVICE_TYPES);
