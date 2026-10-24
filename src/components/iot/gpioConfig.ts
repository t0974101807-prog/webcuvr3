export type GpioPinType =
  | "relay"
  | "temperature"
  | "humidity"
  | "motion"
  | "light"
  | "pwm"
  | "digital_input"
  | "digital_output";

export type GpioPinMode = "INPUT" | "OUTPUT";

export type GpioPinConfig = {
  pin: number;
  type: GpioPinType;
  name: string;
  mode: GpioPinMode;
  current_value: string;
  readable: boolean;
  writable: boolean;
  unit?: string;
};

export type GpioConfigurationForm = {
  pin: string;
  type: GpioPinType;
  name: string;
  mode: GpioPinMode;
};

export function getGpioModeForType(type: GpioPinType): GpioPinMode {
  return ["temperature", "humidity", "motion", "light", "digital_input"].includes(type)
    ? "INPUT"
    : "OUTPUT";
}

export function canControlGpioRelay(
  pin: Pick<GpioPinConfig, "type" | "writable">,
  deviceOnline: boolean,
  mqttConnected: boolean,
): boolean {
  return pin.type === "relay" && pin.writable && deviceOnline && mqttConnected;
}

export function extractGpioPinConfigs(response: unknown): GpioPinConfig[] | null {
  if (!isRecord(response) || response.success !== true) return null;

  const pins = Array.isArray(response.gpio_list)
    ? response.gpio_list
    : Array.isArray(response.data)
      ? response.data
      : null;
  if (!pins) return null;

  return pins.flatMap((pin): GpioPinConfig[] => {
    if (
      !isRecord(pin)
      || typeof pin.pin !== "number"
      || !Number.isInteger(pin.pin)
      || typeof pin.name !== "string"
    ) return [];
    if (!isGpioPinType(pin.type) || !isGpioPinMode(pin.mode)) return [];

    return [{
      pin: pin.pin,
      type: pin.type,
      name: pin.name,
      mode: pin.mode,
      current_value: typeof pin.current_value === "string" ? pin.current_value : "UNKNOWN",
      readable: pin.readable === true,
      writable: pin.writable === true,
      ...(typeof pin.unit === "string" ? { unit: pin.unit } : {}),
    }];
  });
}

export function toGpioConfigurationArgs(
  deviceId: string,
  form: GpioConfigurationForm,
): { device_id: string; pin: number; type: GpioPinType; name: string; mode: GpioPinMode } {
  const pin = Number(form.pin);
  if (!deviceId || !Number.isSafeInteger(pin) || pin < 0 || form.name.trim() === "") {
    throw new Error("Cần chọn thiết bị và nhập mã GPIO, tên chân hợp lệ.");
  }

  return {
    device_id: deviceId,
    pin,
    type: form.type,
    name: form.name.trim(),
    mode: getGpioModeForType(form.type),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isGpioPinType(value: unknown): value is GpioPinType {
  return typeof value === "string" && [
    "relay",
    "temperature",
    "humidity",
    "motion",
    "light",
    "pwm",
    "digital_input",
    "digital_output",
  ].includes(value);
}

function isGpioPinMode(value: unknown): value is GpioPinMode {
  return value === "INPUT" || value === "OUTPUT";
}
