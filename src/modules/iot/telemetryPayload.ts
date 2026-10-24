export interface NormalizedGpioReading {
  pin: number;
  value: string | number | boolean;
}

export interface NormalizedTelemetryPayload {
  device_id: string;
  temperature?: number;
  humidity?: number;
  air_quality?: number;
  pressure?: number;
  weather_condition?: string;
  gpio?: NormalizedGpioReading[];
}

const numericRanges = {
  temperature: { min: -100, max: 200 },
  humidity: { min: 0, max: 100 },
  air_quality: { min: 0, max: 100000 },
  pressure: { min: 0, max: 2000 },
} as const;

type NumericField = keyof typeof numericRanges;

export function normalizeTelemetryPayload(input: unknown):
  | { success: true; data: NormalizedTelemetryPayload }
  | { success: false; message: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { success: false, message: "Telemetry phải là một đối tượng JSON." };
  }

  const body = input as Record<string, unknown>;
  const deviceId = typeof body.device_id === "string" ? body.device_id.trim() : "";
  if (!deviceId) return { success: false, message: "Thiếu device_id." };

  const data: NormalizedTelemetryPayload = { device_id: deviceId };
  for (const field of Object.keys(numericRanges) as NumericField[]) {
    if (!(field in body) || body[field] === null) continue;
    const rawValue = body[field];
    const value = typeof rawValue === "number"
      ? rawValue
      : typeof rawValue === "string" && rawValue.trim()
        ? Number(rawValue)
        : Number.NaN;
    const range = numericRanges[field];
    if (!Number.isFinite(value) || value < range.min || value > range.max || (field === "pressure" && value === 0)) {
      return { success: false, message: `Giá trị ${field} không hợp lệ.` };
    }
    data[field] = value;
  }

  if (body.weather_condition !== undefined && body.weather_condition !== null) {
    if (typeof body.weather_condition !== "string" || body.weather_condition.length > 120) {
      return { success: false, message: "weather_condition phải là chuỗi tối đa 120 ký tự." };
    }
    data.weather_condition = body.weather_condition;
  }

  if (body.gpio !== undefined) {
    if (!Array.isArray(body.gpio)) return { success: false, message: "gpio phải là một danh sách." };
    const readings: NormalizedGpioReading[] = [];
    for (const item of body.gpio) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return { success: false, message: "Mỗi GPIO reading phải có pin và value." };
      }
      const reading = item as Record<string, unknown>;
      const value = reading.value;
      const validValue = typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
      if (!Number.isInteger(reading.pin) || Number(reading.pin) < 0 || !validValue || String(value).length > 128) {
        return { success: false, message: "GPIO reading không hợp lệ." };
      }
      readings.push({ pin: Number(reading.pin), value: value as string | number | boolean });
    }
    data.gpio = readings;
  }

  const hasSensorValue = Object.keys(numericRanges).some(field => data[field as NumericField] !== undefined)
    || data.weather_condition !== undefined
    || Boolean(data.gpio?.length);
  if (!hasSensorValue) return { success: false, message: "Telemetry không chứa dữ liệu cảm biến." };

  return { success: true, data };
}