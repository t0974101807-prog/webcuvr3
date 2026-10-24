import { isIP } from "node:net";

export interface LanMonitorDeviceConfig {
  id: string;
  name: string;
  host: string;
  port: number;
  parentId: string | null;
}

export interface LanMonitorConfig {
  enabled: boolean;
  community: string | null;
  devices: LanMonitorDeviceConfig[];
  pollIntervalMs: number;
  requestTimeoutMs: number;
}

export interface LanMonitorRuntimeConfig extends LanMonitorConfig {
  deviceCommunities?: Record<string, string>;
}

const DEFAULT_POLL_INTERVAL_MS = 15_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 2_500;
const MAX_DEVICES = 32;

export function isPrivateLanIpv4(host: string, allowLoopback = true): boolean {
  if (isIP(host) !== 4) return false;
  const octets = host.split(".").map(Number);
  const [first, second] = octets;
  return first === 10
    || (allowLoopback && first === 127)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}

function readBoundedInteger(
  rawValue: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
  name: string,
): number {
  if (rawValue === undefined || rawValue.trim() === "") return fallback;
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return value;
}

export function parseLanMonitorDevices(rawValue: string | undefined): LanMonitorDeviceConfig[] {
  if (rawValue === undefined || rawValue.trim() === "") return [];

  let value: unknown;
  try {
    value = JSON.parse(rawValue);
  } catch {
    throw new Error("SNMP_DEVICES_JSON must contain a valid JSON array.");
  }

  if (!Array.isArray(value) || value.length > MAX_DEVICES) {
    throw new Error(`SNMP_DEVICES_JSON must be an array of at most ${MAX_DEVICES} devices.`);
  }

  const devices = value.map((item: unknown, index): LanMonitorDeviceConfig => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`SNMP device at index ${index} must be an object.`);
    }

    const source = item as Record<string, unknown>;
    const allowedKeys = new Set(["id", "name", "host", "port", "parentId"]);
    if (Object.keys(source).some((key) => !allowedKeys.has(key))) {
      throw new Error(`SNMP device at index ${index} contains an unsupported field.`);
    }

    const { id, name, host } = source;
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(id)) {
      throw new Error(`SNMP device at index ${index} has an invalid id.`);
    }
    if (typeof name !== "string" || name.trim().length === 0 || name.length > 80) {
      throw new Error(`SNMP device "${id}" must have a name of 1 to 80 characters.`);
    }
    if (typeof host !== "string" || !isIP(host)) {
      throw new Error(`SNMP device "${id}" must use a valid IP address.`);
    }
    if (!isPrivateLanIpv4(host)) {
      throw new Error(`SNMP device "${id}" must use a private LAN IP address.`);
    }

    const port = source.port === undefined ? 161 : source.port;
    if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`SNMP device "${id}" port must be an integer between 1 and 65535.`);
    }

    let parentId: string | null;
    if (source.parentId === undefined || source.parentId === null) {
      parentId = null;
    } else if (typeof source.parentId !== "string" || !/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(source.parentId)) {
      throw new Error(`SNMP device "${id}" has an invalid parentId.`);
    } else {
      parentId = source.parentId;
    }

    return { id, name: name.trim(), host, port, parentId };
  });

  const ids = new Set<string>();
  for (const device of devices) {
    if (ids.has(device.id)) throw new Error("SNMP device ids must be unique.");
    ids.add(device.id);
  }

  for (const device of devices) {
    if (device.parentId !== null && !ids.has(device.parentId)) {
      throw new Error(`SNMP device "${device.id}" references an unknown parentId.`);
    }
  }

  const parentsById = new Map(devices.map(({ id, parentId }) => [id, parentId]));
  for (const device of devices) {
    const ancestors = new Set<string>([device.id]);
    let parentId = device.parentId;
    while (parentId !== null) {
      if (ancestors.has(parentId)) throw new Error("SNMP device parent relationships must not contain a cycle.");
      ancestors.add(parentId);
      parentId = parentsById.get(parentId) ?? null;
    }
  }

  return devices;
}

export function readLanMonitorConfig(
  environment: NodeJS.ProcessEnv = process.env,
): LanMonitorConfig {
  const devices = parseLanMonitorDevices(environment.SNMP_DEVICES_JSON);
  const communityValue = environment.SNMP_COMMUNITY;
  const community = communityValue && communityValue.trim().length > 0 ? communityValue : null;

  if (devices.length > 0 && !community) {
    throw new Error("SNMP_COMMUNITY must be set when SNMP devices are configured.");
  }
  if (community && (community.length > 255 || /[\u0000-\u001f\u007f]/.test(community))) {
    throw new Error("SNMP_COMMUNITY must be at most 255 characters and contain no control characters.");
  }

  return {
    enabled: devices.length > 0 && community !== null,
    community: devices.length > 0 ? community : null,
    devices,
    pollIntervalMs: readBoundedInteger(
      environment.SNMP_POLL_INTERVAL_MS,
      DEFAULT_POLL_INTERVAL_MS,
      5_000,
      300_000,
      "SNMP_POLL_INTERVAL_MS",
    ),
    requestTimeoutMs: readBoundedInteger(
      environment.SNMP_REQUEST_TIMEOUT_MS,
      DEFAULT_REQUEST_TIMEOUT_MS,
      500,
      5_000,
      "SNMP_REQUEST_TIMEOUT_MS",
    ),
  };
}
