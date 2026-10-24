import type { LanDeviceSnapshot, LanTopologySnapshot } from "../services/LanTopologyMonitor";

const DEMO_DEVICES: LanDeviceSnapshot[] = [
  {
    id: "demo-router",
    name: "Router văn phòng (mô phỏng)",
    host: "192.168.1.1",
    parentId: null,
    status: "ONLINE",
    systemName: "office-gateway.example",
    description: "SNMP v2c demo gateway",
    uptimeSeconds: 1_247_400,
    interfaces: [
      { index: 1, name: "WAN", status: "UP", receiveBytesPerSecond: 384_000, transmitBytesPerSecond: 192_000 },
      { index: 2, name: "LAN", status: "UP", receiveBytesPerSecond: 128_000, transmitBytesPerSecond: 256_000 },
      { index: 3, name: "Guest Wi-Fi", status: "DOWN", receiveBytesPerSecond: 0, transmitBytesPerSecond: 0 },
    ],
    receiveBytesPerSecond: 512_000,
    transmitBytesPerSecond: 448_000,
    errorCode: null,
    interfaceWarning: null,
  },
  {
    id: "demo-switch",
    name: "Switch tầng 1 (mô phỏng)",
    host: "192.168.1.2",
    parentId: "demo-router",
    status: "ONLINE",
    systemName: "floor-1-switch.example",
    description: "SNMP v2c demo access switch",
    uptimeSeconds: 642_180,
    interfaces: [
      { index: 1, name: "Uplink to router", status: "UP", receiveBytesPerSecond: 256_000, transmitBytesPerSecond: 384_000 },
      { index: 2, name: "Reception desk", status: "UP", receiveBytesPerSecond: 48_000, transmitBytesPerSecond: 32_000 },
      { index: 3, name: "Meeting room", status: "UP", receiveBytesPerSecond: 96_000, transmitBytesPerSecond: 64_000 },
      { index: 4, name: "Unused port 4", status: "DOWN", receiveBytesPerSecond: 0, transmitBytesPerSecond: 0 },
    ],
    receiveBytesPerSecond: 400_000,
    transmitBytesPerSecond: 480_000,
    errorCode: null,
    interfaceWarning: null,
  },
];

export function createLanTopologyDemoSnapshot(): LanTopologySnapshot {
  return {
    configured: true,
    status: "ONLINE",
    lastUpdatedAt: new Date().toISOString(),
    pollIntervalMs: 15_000,
    devices: DEMO_DEVICES.map((device) => ({
      ...device,
      interfaces: device.interfaces.map((networkInterface) => ({ ...networkInterface })),
    })),
    links: [{
      parentId: "demo-router",
      childId: "demo-switch",
      parentInterfaceIndex: 2,
      childInterfaceIndex: 1,
    }],
  };
}

export function isLanTopologyDemoLinkConnected(
  snapshot: LanTopologySnapshot,
  link: LanTopologySnapshot["links"][number],
): boolean {
  const parent = snapshot.devices.find(({ id }) => id === link.parentId);
  const child = snapshot.devices.find(({ id }) => id === link.childId);
  if (!parent || !child || parent.status !== "ONLINE" || child.status !== "ONLINE") return false;

  const parentInterface = parent.interfaces.find(({ index }) => index === link.parentInterfaceIndex);
  const childInterface = child.interfaces.find(({ index }) => index === link.childInterfaceIndex);
  return (!link.parentInterfaceIndex || parentInterface?.status === "UP")
    && (!link.childInterfaceIndex || childInterface?.status === "UP");
}

export function toggleLanTopologyDemoDevice(
  snapshot: LanTopologySnapshot,
  deviceId: string,
): LanTopologySnapshot {
  const deviceToToggle = snapshot.devices.find(({ id }) => id === deviceId);
  const originalDevice = DEMO_DEVICES.find(({ id }) => id === deviceId);
  if (!deviceToToggle || !originalDevice) throw new Error("Demo device was not found.");

  const nextStatus = deviceToToggle.status === "ONLINE" ? "OFFLINE" : "ONLINE";
  const devices = snapshot.devices.map((device) => {
    if (device.id !== deviceId) return device;
    if (nextStatus === "ONLINE") {
      return {
        ...originalDevice,
        interfaces: originalDevice.interfaces.map((networkInterface) => ({ ...networkInterface })),
      };
    }
    return {
      ...device,
      status: "OFFLINE" as const,
      receiveBytesPerSecond: 0,
      transmitBytesPerSecond: 0,
      interfaces: device.interfaces.map((networkInterface) => ({
        ...networkInterface,
        receiveBytesPerSecond: 0,
        transmitBytesPerSecond: 0,
      })),
      errorCode: "DEVICE_UNREACHABLE" as const,
    };
  });
  const onlineCount = devices.filter(({ status }) => status === "ONLINE").length;

  return {
    ...snapshot,
    status: onlineCount === 0 ? "OFFLINE" : onlineCount === devices.length ? "ONLINE" : "DEGRADED",
    lastUpdatedAt: new Date().toISOString(),
    devices,
  };
}

export function toggleLanTopologyDemoInterface(
  snapshot: LanTopologySnapshot,
  deviceId: string,
  interfaceIndex: number,
): LanTopologySnapshot {
  const device = snapshot.devices.find(({ id }) => id === deviceId);
  const originalDevice = DEMO_DEVICES.find(({ id }) => id === deviceId);
  const networkInterface = device?.interfaces.find(({ index }) => index === interfaceIndex);
  const originalInterface = originalDevice?.interfaces.find(({ index }) => index === interfaceIndex);
  if (!device || !originalDevice || !networkInterface || !originalInterface) {
    throw new Error("Demo interface was not found.");
  }
  if (device.status !== "ONLINE") throw new Error("Cannot change an interface on an offline demo device.");

  const nextStatus = networkInterface.status === "UP" ? "DOWN" : "UP";
  const interfaces = device.interfaces.map((current) => {
    if (current.index !== interfaceIndex) return current;
    return nextStatus === "UP"
      ? { ...originalInterface, status: "UP" as const }
      : { ...current, status: "DOWN" as const, receiveBytesPerSecond: 0, transmitBytesPerSecond: 0 };
  });
  const devices = snapshot.devices.map((current) => current.id === deviceId
    ? {
      ...current,
      interfaces,
      receiveBytesPerSecond: interfaces.reduce((total, item) => total + item.receiveBytesPerSecond, 0),
      transmitBytesPerSecond: interfaces.reduce((total, item) => total + item.transmitBytesPerSecond, 0),
    }
    : current);

  return { ...snapshot, lastUpdatedAt: new Date().toISOString(), devices };
}
