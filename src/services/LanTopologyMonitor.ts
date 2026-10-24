import { createHash } from "node:crypto";
import * as snmp from "net-snmp";
import type { Session, TableColumnsData, Varbind, VarbindValue } from "net-snmp";
import { readLanMonitorConfig, type LanMonitorRuntimeConfig } from "./LanTopologyConfig";
import { calculateBytesPerSecond } from "./LanTopologyModel";

export type LanDeviceStatus = "ONLINE" | "OFFLINE";
export type LanInterfaceStatus = "UP" | "DOWN" | "TESTING" | "UNKNOWN" | "DORMANT" | "NOT_PRESENT" | "LOWER_LAYER_DOWN";

export interface LanInterfaceSnapshot {
  index: number;
  name: string;
  status: LanInterfaceStatus;
  receiveBytesPerSecond: number;
  transmitBytesPerSecond: number;
}

export interface LanDeviceSnapshot {
  id: string;
  name: string;
  host: string;
  parentId: string | null;
  status: LanDeviceStatus;
  systemName: string | null;
  description: string | null;
  uptimeSeconds: number | null;
  interfaces: LanInterfaceSnapshot[];
  receiveBytesPerSecond: number;
  transmitBytesPerSecond: number;
  errorCode: "DEVICE_UNREACHABLE" | null;
  interfaceWarning: "INTERFACES_UNAVAILABLE" | null;
}

export interface LanTopologySnapshot {
  configured: boolean;
  status: "NOT_CONFIGURED" | "ONLINE" | "DEGRADED" | "OFFLINE";
  lastUpdatedAt: string | null;
  pollIntervalMs: number;
  devices: LanDeviceSnapshot[];
  links: Array<{
    parentId: string;
    childId: string;
    parentInterfaceIndex?: number;
    childInterfaceIndex?: number;
  }>;
}

interface CounterSample {
  received: bigint | null;
  transmitted: bigint | null;
  sampledAt: number;
}

interface RawInterface {
  index: number;
  name: string;
  status: LanInterfaceStatus;
  received: bigint | null;
  transmitted: bigint | null;
}

const SYSTEM_OIDS = {
  description: "1.3.6.1.2.1.1.1.0",
  uptime: "1.3.6.1.2.1.1.3.0",
  name: "1.3.6.1.2.1.1.5.0",
};
const IF_X_TABLE_OID = "1.3.6.1.2.1.31.1.1";
const IF_TABLE_OID = "1.3.6.1.2.1.2.2";
const interfaceCounters = new Map<string, CounterSample>();

let cachedSnapshot: LanTopologySnapshot | null = null;
let cachedAt = 0;
let cachedConfigKey = "";
let inFlight: { configKey: string; promise: Promise<LanTopologySnapshot> } | null = null;

function readValue(session: Session, oids: string[]): Promise<Varbind[]> {
  return new Promise((resolve, reject) => {
    session.get(oids, (error, varbinds) => {
      if (error) {
        reject(error);
        return;
      }
      if (!varbinds || varbinds.some((varbind) => snmp.isVarbindError(varbind))) {
        reject(new Error("SNMP system query failed."));
        return;
      }
      resolve(varbinds);
    });
  });
}

function readColumns(
  session: Session,
  oid: string,
  columns: string[],
): Promise<TableColumnsData> {
  return new Promise((resolve, reject) => {
    session.tableColumns(oid, columns, 10, (error, table) => {
      if (error || !table) {
        reject(error ?? new Error("SNMP interface query returned no data."));
        return;
      }
      const normalized: TableColumnsData = Object.fromEntries(columns.map((column) => [column, {}]));
      // The runtime returns instance-keyed rows, although @types/net-snmp declares columns first.
      const rows = table as unknown as Record<string, Record<string, VarbindValue>>;
      for (const [index, row] of Object.entries(rows)) {
        for (const column of columns) {
          if (Object.hasOwn(row, column)) normalized[column]![Number(index)] = row[column]!;
        }
      }
      resolve(normalized);
    });
  });
}

function valueAsText(value: VarbindValue | undefined): string | null {
  if (typeof value === "string") return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160) || null;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (Buffer.isBuffer(value)) return value.toString("utf8").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160) || null;
  return null;
}

function valueAsNumber(value: VarbindValue | undefined): number | null {
  const numericValue = typeof value === "bigint" ? Number(value) : typeof value === "number" ? value : null;
  return numericValue !== null && Number.isFinite(numericValue) ? numericValue : null;
}

function valueAsCounter(value: VarbindValue | undefined): bigint | null {
  if (typeof value === "bigint" && value >= 0n) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  if (Buffer.isBuffer(value)) {
    if (value.length === 8) return value.readBigUInt64BE();
    const text = value.toString("utf8");
    if (/^\d+$/.test(text)) return BigInt(text);
  }
  return null;
}

function interfaceStatus(value: VarbindValue | undefined): LanInterfaceStatus {
  switch (valueAsNumber(value)) {
    case 1: return "UP";
    case 2: return "DOWN";
    case 3: return "TESTING";
    case 5: return "DORMANT";
    case 6: return "NOT_PRESENT";
    case 7: return "LOWER_LAYER_DOWN";
    default: return "UNKNOWN";
  }
}

function valuesForColumn(table: TableColumnsData, column: string): Record<string, VarbindValue> {
  return table[column] ?? {};
}

function readInterfaces(
  extensionTable: TableColumnsData,
  baseTable: TableColumnsData,
  deviceKey: string,
  sampledAt: number,
): LanInterfaceSnapshot[] {
  const names = valuesForColumn(extensionTable, "1");
  const received = valuesForColumn(extensionTable, "6");
  const transmitted = valuesForColumn(extensionTable, "10");
  const statuses = valuesForColumn(baseTable, "8");
  const indexes = new Set([...Object.keys(names), ...Object.keys(received), ...Object.keys(transmitted), ...Object.keys(statuses)]);

  return [...indexes]
    .map(Number)
    .filter((index) => Number.isSafeInteger(index) && index > 0)
    .sort((left, right) => left - right)
    .map((index) => {
      const indexKey = String(index);
      const counterKey = `${deviceKey}:${index}`;
      const currentReceived = valueAsCounter(received[indexKey]);
      const currentTransmitted = valueAsCounter(transmitted[indexKey]);
      const previous = interfaceCounters.get(counterKey);
      const elapsedMs = previous ? sampledAt - previous.sampledAt : 0;
      const interfaceSnapshot = {
        index,
        name: valueAsText(names[indexKey]) ?? `Interface ${index}`,
        status: interfaceStatus(statuses[indexKey]),
        receiveBytesPerSecond: calculateBytesPerSecond(previous?.received ?? null, currentReceived ?? 0n, elapsedMs),
        transmitBytesPerSecond: calculateBytesPerSecond(previous?.transmitted ?? null, currentTransmitted ?? 0n, elapsedMs),
      };
      interfaceCounters.set(counterKey, {
        received: currentReceived,
        transmitted: currentTransmitted,
        sampledAt,
      });
      return interfaceSnapshot;
    });
}

function sumRates(interfaces: LanInterfaceSnapshot[], direction: "receive" | "transmit"): number {
  return interfaces.reduce(
    (total, item) => total + (direction === "receive" ? item.receiveBytesPerSecond : item.transmitBytesPerSecond),
    0,
  );
}

async function pollDevice(
  device: ReturnType<typeof readLanMonitorConfig>["devices"][number],
  community: string,
  timeoutMs: number,
  sampledAt: number,
): Promise<LanDeviceSnapshot> {
  const session = snmp.createSession(device.host, community, {
    version: snmp.Version2c,
    port: device.port,
    timeout: timeoutMs,
    retries: 0,
    transport: "udp4",
  });
  let timeout: NodeJS.Timeout | undefined;

  try {
    const poll = async (): Promise<LanDeviceSnapshot> => {
      const systemVarbinds = await readValue(session, [
        SYSTEM_OIDS.name,
        SYSTEM_OIDS.description,
        SYSTEM_OIDS.uptime,
      ]);
      const [extensionResult, baseResult] = await Promise.allSettled([
        readColumns(session, IF_X_TABLE_OID, ["1", "6", "10"]),
        readColumns(session, IF_TABLE_OID, ["8"]),
      ]);
      const interfaces = extensionResult.status === "fulfilled" && baseResult.status === "fulfilled"
        ? readInterfaces(
          extensionResult.value,
          baseResult.value,
          `${device.id}:${device.host}:${device.port}`,
          sampledAt,
        )
        : [];
      const [systemName, description, uptimeTicks] = systemVarbinds.map((varbind) => varbind.value);

      return {
        id: device.id,
        name: device.name,
        host: device.host,
        parentId: device.parentId,
        status: "ONLINE",
        systemName: valueAsText(systemName),
        description: valueAsText(description),
        uptimeSeconds: uptimeTicks === undefined || uptimeTicks === null
          ? null
          : Math.max(0, Math.floor((valueAsNumber(uptimeTicks) ?? 0) / 100)),
        interfaces,
        receiveBytesPerSecond: sumRates(interfaces, "receive"),
        transmitBytesPerSecond: sumRates(interfaces, "transmit"),
        errorCode: null,
        interfaceWarning: extensionResult.status === "fulfilled" && baseResult.status === "fulfilled"
          ? null
          : "INTERFACES_UNAVAILABLE",
      };
    };

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        session.close();
        reject(new Error("SNMP device request exceeded its time budget."));
      }, Math.min(20_000, Math.max(timeoutMs * 4, 10_000)));
    });
    return await Promise.race([poll(), timeoutPromise]);
  } finally {
    if (timeout) clearTimeout(timeout);
    session.close();
  }
}

function buildConfigKey(config: LanMonitorRuntimeConfig): string {
  const secretDigest = createHash("sha256").update(JSON.stringify({
    community: config.community ?? "",
    deviceCommunities: config.deviceCommunities ?? {},
  })).digest("hex");
  return createHash("sha256").update(JSON.stringify({
    secretDigest,
    devices: config.devices,
    pollIntervalMs: config.pollIntervalMs,
    requestTimeoutMs: config.requestTimeoutMs,
  })).digest("hex");
}

function emptySnapshot(pollIntervalMs: number): LanTopologySnapshot {
  return {
    configured: false,
    status: "NOT_CONFIGURED",
    lastUpdatedAt: null,
    pollIntervalMs,
    devices: [],
    links: [],
  };
}

async function pollConfiguredDevices(
  config: LanMonitorRuntimeConfig,
): Promise<LanTopologySnapshot> {
  const sampledAt = Date.now();
  const results = await Promise.all(config.devices.map(async (device): Promise<LanDeviceSnapshot> => {
    try {
      const community = config.deviceCommunities?.[device.id] ?? config.community;
      if (!community) throw new Error("SNMP community is required to poll the configured device.");
      return await pollDevice(device, community, config.requestTimeoutMs, sampledAt);
    } catch {
      for (const key of interfaceCounters.keys()) {
        if (key.startsWith(`${device.id}:`)) interfaceCounters.delete(key);
      }
      console.warn("[LanTopology] SNMP poll failed for a configured device.", { deviceId: device.id });
      return {
        id: device.id,
        name: device.name,
        host: device.host,
        parentId: device.parentId,
        status: "OFFLINE",
        systemName: null,
        description: null,
        uptimeSeconds: null,
        interfaces: [],
        receiveBytesPerSecond: 0,
        transmitBytesPerSecond: 0,
        errorCode: "DEVICE_UNREACHABLE",
        interfaceWarning: null,
      };
    }
  }));
  const onlineCount = results.filter(({ status }) => status === "ONLINE").length;
  const status = onlineCount === 0 ? "OFFLINE" : onlineCount === results.length ? "ONLINE" : "DEGRADED";

  return {
    configured: true,
    status,
    lastUpdatedAt: new Date(sampledAt).toISOString(),
    pollIntervalMs: config.pollIntervalMs,
    devices: results,
    links: config.devices.flatMap(({ id, parentId }) => parentId ? [{ parentId, childId: id }] : []),
  };
}

export async function testLanDeviceConnection(
  device: ReturnType<typeof readLanMonitorConfig>["devices"][number],
  community: string,
  timeoutMs = 2_500,
): Promise<LanDeviceSnapshot> {
  return pollDevice(device, community, timeoutMs, Date.now());
}

export async function getLanTopologySnapshot(
  runtimeConfig: LanMonitorRuntimeConfig = readLanMonitorConfig(),
): Promise<LanTopologySnapshot> {
  const config = runtimeConfig;
  if (!config.enabled) {
    cachedSnapshot = null;
    cachedAt = 0;
    cachedConfigKey = "";
    return emptySnapshot(config.pollIntervalMs);
  }

  const configKey = buildConfigKey(config);
  if (cachedSnapshot && cachedConfigKey === configKey && Date.now() - cachedAt < config.pollIntervalMs) {
    return cachedSnapshot;
  }
  if (inFlight?.configKey === configKey) return inFlight.promise;

  const promise = pollConfiguredDevices(config).then((snapshot) => {
    cachedSnapshot = snapshot;
    cachedAt = Date.now();
    cachedConfigKey = configKey;
    return snapshot;
  }).finally(() => {
    if (inFlight?.configKey === configKey) inFlight = null;
  });
  inFlight = { configKey, promise };
  return promise;
}
