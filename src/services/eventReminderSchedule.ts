export function getReminderOffsetMs(reminder: unknown): number | null {
  const value = String(reminder || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!value || value === "none" || value === "không_nhắc_nhở" || value === "stop") return null;
  if (value.includes("15")) return 15 * 60 * 1000;
  if (value.includes("1_hour") || value.includes("1hour") || value.includes("giờ")) return 60 * 60 * 1000;
  if (value.includes("1_day") || value.includes("1day") || value.includes("ngày")) return 24 * 60 * 60 * 1000;
  return null;
}

export function isReminderDue(eventAt: number, reminder: unknown, now: number): boolean {
  const offset = getReminderOffsetMs(reminder);
  if (offset === null || !Number.isFinite(eventAt) || !Number.isFinite(now)) return false;
  return now >= eventAt - offset && now < eventAt;
}