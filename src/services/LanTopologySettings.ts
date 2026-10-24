import { randomUUID } from "node:crypto";
import db from "../db/database";
import {
  isPrivateLanIpv4,
  parseLanMonitorDevices,
  readLanMonitorConfig,
  type LanMonitorConfig,
  type LanMonitorDeviceConfig,
  type LanMonitorRuntimeConfig,
} from "./LanTopologyConfig";
import { decryptSecret, encryptSensitiveValue, isEncryptedSecret } from "./secretEncryption";

const SETTING_KEY = "system.lan_topology.devices";
const MAX_DEVICES = 32;
type SettingsDatabase = Pick<typeof db, "prepare">;

interface StoredDevice extends LanMonitorDeviceConfig {
  community: string;
}

interface DeviceMetadata extends LanMonitorDeviceConfig {
  communityConfigured: boolean;
}

interface StoredConfig {
  version: 1;
  devices: StoredDevice[];
}

interface AddLanDeviceInput {
  name: string;
  host: string;
  port: number;
  community: string;
}

export interface LanDeviceConnectionDraft {
  device: LanMonitorDeviceConfig;
  community: string;
}

function parseAddDeviceInput(input: unknown): AddLanDeviceInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Device configuration must be an object.");
  }
  const source = input as Record<string, unknown>;
  const allowedKeys = new Set(["name", "host", "port", "community"]);
  if (Object.keys(source).some((key) => !allowedKeys.has(key))) {
    throw new Error("Device configuration contains an unsupported field.");
  }

  const id = randomUUID().replaceAll("-", "");
  const devices = parseLanMonitorDevices(JSON.stringify([{
    id,
    name: source.name,
    host: source.host,
    port: source.port,
    parentId: null,
  }]));
  const device = devices[0];
  if (!device || !isPrivateLanIpv4(device.host, false)) {
    throw new Error("Device host must be a private LAN IPv4 address.");
  }
  if (
    typeof source.community !== "string"
    || source.community.trim().length === 0
    || source.community.length > 255
    || /[\u0000-\u001f\u007f]/.test(source.community)
  ) {
    throw new Error("A valid read-only SNMP community is required.");
  }

  return {
    name: device.name,
    host: device.host,
    port: device.port,
    community: source.community,
  };
}

function deviceMetadata(device: LanMonitorDeviceConfig): DeviceMetadata {
  return { ...device, communityConfigured: true };
}

export function createLanTopologySettings(database: SettingsDatabase = db) {
  function readStoredConfig(): StoredConfig | null {
    const row = database.prepare("SELECT value FROM settings WHERE key = ?").get(SETTING_KEY) as
      | { value: string }
      | undefined;
    if (!row) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(row.value);
    } catch {
      throw new Error("Stored LAN monitoring configuration is invalid.");
    }
    if (
      !parsed
      || typeof parsed !== "object"
      || (parsed as Record<string, unknown>).version !== 1
      || !Array.isArray((parsed as Record<string, unknown>).devices)
    ) {
      throw new Error("Stored LAN monitoring configuration is invalid.");
    }

    const storedDevices = (parsed as { devices: unknown[] }).devices;
    if (storedDevices.length > MAX_DEVICES) {
      throw new Error("Stored LAN monitoring configuration exceeds the device limit.");
    }
    const parsedDevices = storedDevices.map((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`Stored LAN device at index ${index} is invalid.`);
      }
      const source = entry as Record<string, unknown>;
      if (typeof source.community !== "string" || !isEncryptedSecret(source.community)) {
        throw new Error(`Stored LAN device at index ${index} has no encrypted community.`);
      }
      return {
        id: source.id,
        name: source.name,
        host: source.host,
        port: source.port,
        parentId: source.parentId,
        community: source.community,
      };
    });
    const devices = parseLanMonitorDevices(JSON.stringify(
      parsedDevices.map(({ community: _community, ...device }) => device),
    ));
    const devicesWithSecrets = devices.map((device, index) => {
      if (!isPrivateLanIpv4(device.host, false)) {
        throw new Error(`Stored LAN device at index ${index} has an invalid host.`);
      }
      return { ...device, community: parsedDevices[index]!.community as string };
    });

    return { version: 1, devices: devicesWithSecrets };
  }

  function readEnvironmentConfig(environment: NodeJS.ProcessEnv): LanMonitorConfig {
    return readLanMonitorConfig(environment);
  }

  function getRuntimeConfig(environment: NodeJS.ProcessEnv = process.env): LanMonitorRuntimeConfig {
    const stored = readStoredConfig();
    if (!stored) return readEnvironmentConfig(environment);

    const defaults = readLanMonitorConfig({
      ...environment,
      SNMP_DEVICES_JSON: "[]",
      SNMP_COMMUNITY: "",
    });
    const devices = stored.devices.map(({ community: _community, ...device }) => device);
    return {
      ...defaults,
      enabled: devices.length > 0,
      community: null,
      devices,
      deviceCommunities: Object.fromEntries(
        stored.devices.map(({ id, community }) => [id, decryptSecret(community)]),
      ),
    };
  }

  function listDevices(environment: NodeJS.ProcessEnv = process.env): {
    devices: DeviceMetadata[];
    pollIntervalMs: number;
  } {
    const stored = readStoredConfig();
    if (stored) {
      const defaults = readLanMonitorConfig({
        ...environment,
        SNMP_DEVICES_JSON: "[]",
        SNMP_COMMUNITY: "",
      });
      return {
        devices: stored.devices.map(({ community: _community, ...device }) => deviceMetadata(device)),
        pollIntervalMs: defaults.pollIntervalMs,
      };
    }

    const config = readEnvironmentConfig(environment);
    return {
      devices: config.devices.map(deviceMetadata),
      pollIntervalMs: config.pollIntervalMs,
    };
  }

  function saveDevices(devices: Array<{ device: LanMonitorDeviceConfig; community: string }>): void {
    const serialized: StoredConfig = {
      version: 1,
      devices: devices.map(({ device, community }) => ({
        ...device,
        community: encryptSensitiveValue(community),
      })),
    };
    database.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(SETTING_KEY, JSON.stringify(serialized));
  }

  function validateDevice(input: unknown, environment: NodeJS.ProcessEnv = process.env): LanDeviceConnectionDraft {
    const draft = parseAddDeviceInput(input);
    const config = getRuntimeConfig(environment);
    if (config.devices.length >= MAX_DEVICES) {
      throw new Error(`At most ${MAX_DEVICES} LAN devices can be configured.`);
    }
    if (config.devices.some((device) => device.host === draft.host && device.port === draft.port)) {
      throw new Error("A device with this host and port is already configured.");
    }
    return {
      device: {
        id: randomUUID().replaceAll("-", ""),
        name: draft.name,
        host: draft.host,
        port: draft.port,
        parentId: null,
      },
      community: draft.community,
    };
  }

  function addDevice(input: unknown, environment: NodeJS.ProcessEnv = process.env): DeviceMetadata {
    const newDevice = validateDevice(input, environment);
    const config = getRuntimeConfig(environment);
    const existingCommunities = config.deviceCommunities ?? {};
    const devices = config.devices.map((device) => ({
      device,
      community: existingCommunities[device.id] ?? config.community ?? "",
    }));
    devices.push({
      device: newDevice.device,
      community: newDevice.community,
    });
    saveDevices(devices);
    return deviceMetadata(devices[devices.length - 1]!.device);
  }

  function removeDevice(id: string, environment: NodeJS.ProcessEnv = process.env): void {
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(id)) {
      throw new Error("Device identifier is invalid.");
    }
    const config = getRuntimeConfig(environment);
    const device = config.devices.find((candidate) => candidate.id === id);
    if (!device) throw new Error("Device was not found.");

    const communities = config.deviceCommunities ?? {};
    saveDevices(config.devices
      .filter((candidate) => candidate.id !== id)
      .map((candidate) => ({
        device: {
          ...candidate,
          parentId: candidate.parentId === id ? null : candidate.parentId,
        },
        community: communities[candidate.id] ?? config.community ?? "",
      })));
  }

  return { addDevice, getRuntimeConfig, listDevices, removeDevice, validateDevice };
}

export const lanTopologySettings = createLanTopologySettings();
