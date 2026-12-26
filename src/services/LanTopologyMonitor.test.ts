import assert from "node:assert/strict";
import { waitForTestInterval } from "../testUtils/testClock";
import { createSocket, type Socket } from "node:dgram";
import { test } from "node:test";
import * as snmp from "net-snmp";
import { getLanTopologySnapshot } from "./LanTopologyMonitor";

async function getAvailableUdpPort(): Promise<number> {
  const socket = createSocket("udp4");
  await new Promise<void>((resolve, reject) => {
    socket.once("error", reject);
    socket.bind(0, "127.0.0.1", resolve);
  });
  const address = socket.address();
  if (typeof address === "string") {
    await new Promise<void>((resolve) => socket.close(resolve));
    throw new Error("Could not reserve a local UDP port.");
  }
  await new Promise<void>((resolve) => socket.close(resolve));
  return address.port;
}

function encodeCounter64(value: bigint): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(value);
  return buffer;
}

test("LAN topology snapshot is safely empty when SNMP is not configured", async () => {
  const originalEnvironment = {
    devices: process.env.SNMP_DEVICES_JSON,
    community: process.env.SNMP_COMMUNITY,
    interval: process.env.SNMP_POLL_INTERVAL_MS,
    timeout: process.env.SNMP_REQUEST_TIMEOUT_MS,
  };
  delete process.env.SNMP_DEVICES_JSON;
  delete process.env.SNMP_COMMUNITY;
  delete process.env.SNMP_POLL_INTERVAL_MS;
  delete process.env.SNMP_REQUEST_TIMEOUT_MS;

  try {
    assert.deepEqual(await getLanTopologySnapshot(), {
      configured: false,
      status: "NOT_CONFIGURED",
      lastUpdatedAt: null,
      pollIntervalMs: 15_000,
      devices: [],
      links: [],
    });
  } finally {
    if (originalEnvironment.devices === undefined) delete process.env.SNMP_DEVICES_JSON;
    else process.env.SNMP_DEVICES_JSON = originalEnvironment.devices;
    if (originalEnvironment.community === undefined) delete process.env.SNMP_COMMUNITY;
    else process.env.SNMP_COMMUNITY = originalEnvironment.community;
    if (originalEnvironment.interval === undefined) delete process.env.SNMP_POLL_INTERVAL_MS;
    else process.env.SNMP_POLL_INTERVAL_MS = originalEnvironment.interval;
    if (originalEnvironment.timeout === undefined) delete process.env.SNMP_REQUEST_TIMEOUT_MS;
    else process.env.SNMP_REQUEST_TIMEOUT_MS = originalEnvironment.timeout;
  }
});

test("configured LAN devices return an offline status without exposing the SNMP community", async () => {
  const originalEnvironment = {
    devices: process.env.SNMP_DEVICES_JSON,
    community: process.env.SNMP_COMMUNITY,
    interval: process.env.SNMP_POLL_INTERVAL_MS,
    timeout: process.env.SNMP_REQUEST_TIMEOUT_MS,
  };
  process.env.SNMP_DEVICES_JSON = JSON.stringify([
    { id: "loopback-test", name: "Loopback test", host: "127.0.0.1", port: 9 },
  ]);
  process.env.SNMP_COMMUNITY = "local-test-community";
  process.env.SNMP_POLL_INTERVAL_MS = "5000";
  process.env.SNMP_REQUEST_TIMEOUT_MS = "500";

  try {
    const snapshot = await getLanTopologySnapshot();
    assert.equal(snapshot.configured, true);
    assert.equal(snapshot.status, "OFFLINE");
    assert.equal(snapshot.devices[0]?.status, "OFFLINE");
    assert.equal(snapshot.devices[0]?.errorCode, "DEVICE_UNREACHABLE");
    assert.equal(JSON.stringify(snapshot).includes("local-test-community"), false);
  } finally {
    if (originalEnvironment.devices === undefined) delete process.env.SNMP_DEVICES_JSON;
    else process.env.SNMP_DEVICES_JSON = originalEnvironment.devices;
    if (originalEnvironment.community === undefined) delete process.env.SNMP_COMMUNITY;
    else process.env.SNMP_COMMUNITY = originalEnvironment.community;
    if (originalEnvironment.interval === undefined) delete process.env.SNMP_POLL_INTERVAL_MS;
    else process.env.SNMP_POLL_INTERVAL_MS = originalEnvironment.interval;
    if (originalEnvironment.timeout === undefined) delete process.env.SNMP_REQUEST_TIMEOUT_MS;
    else process.env.SNMP_REQUEST_TIMEOUT_MS = originalEnvironment.timeout;
  }
});

test("polls an SNMP agent locally and reports identity, interface state, and traffic rates", async () => {
  const originalEnvironment = {
    devices: process.env.SNMP_DEVICES_JSON,
    community: process.env.SNMP_COMMUNITY,
    interval: process.env.SNMP_POLL_INTERVAL_MS,
    timeout: process.env.SNMP_REQUEST_TIMEOUT_MS,
  };
  const community = "local-integration-only";
  const pollIntervalMs = 5_000;
  const port = await getAvailableUdpPort();
  const agent = snmp.createAgent({
    address: "127.0.0.1",
    port,
    transport: "udp4",
  }, () => {});
  const mib = agent.getMib();
  agent.getAuthorizer().addCommunity(community);

  const registerScalar = (
    name: string,
    oid: string,
    type: number,
    value: string | number,
  ) => {
    agent.registerProvider({
      name,
      type: snmp.MibProviderType.Scalar,
      oid,
      scalarType: type,
      maxAccess: snmp.MaxAccess["read-only"],
    });
    mib.setScalarValue(name, value);
  };

  registerScalar("testSysName", "1.3.6.1.2.1.1.5", snmp.ObjectType.OctetString, "simulated-switch");
  registerScalar("testSysDescr", "1.3.6.1.2.1.1.1", snmp.ObjectType.OctetString, "Local SNMP test agent");
  registerScalar("testSysUpTime", "1.3.6.1.2.1.1.3", snmp.ObjectType.TimeTicks, 123_400);

  agent.registerProvider({
    name: "testIfXTable",
    type: snmp.MibProviderType.Table,
    oid: "1.3.6.1.2.1.31.1.1.1",
    maxAccess: snmp.MaxAccess["not-accessible"],
    tableColumns: [
      { number: 1, name: "ifName", type: snmp.ObjectType.OctetString, maxAccess: snmp.MaxAccess["read-only"] },
      { number: 2, name: "ifIndex", type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess["read-only"] },
      { number: 6, name: "ifHCInOctets", type: snmp.ObjectType.Counter64, maxAccess: snmp.MaxAccess["read-only"] },
      { number: 10, name: "ifHCOutOctets", type: snmp.ObjectType.Counter64, maxAccess: snmp.MaxAccess["read-only"] },
    ],
    tableIndex: [{ columnName: "ifIndex" }],
  });
  agent.registerProvider({
    name: "testIfTable",
    type: snmp.MibProviderType.Table,
    oid: "1.3.6.1.2.1.2.2.1",
    maxAccess: snmp.MaxAccess["not-accessible"],
    tableColumns: [
      { number: 1, name: "ifIndex", type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess["read-only"] },
      { number: 8, name: "ifOperStatus", type: snmp.ObjectType.Integer, maxAccess: snmp.MaxAccess["read-only"] },
    ],
    tableIndex: [{ columnName: "ifIndex" }],
  });
  mib.addTableRow("testIfXTable", ["eth0", 1, encodeCounter64(1_000n), encodeCounter64(2_000n)]);
  mib.addTableRow("testIfTable", [1, 1]);

  const listener = Object.values(agent.listener.sockets)[0] as Socket | undefined;
  if (!listener) throw new Error("The local SNMP agent did not create a UDP listener.");
  await new Promise<void>((resolve, reject) => {
    listener.once("listening", resolve);
    listener.once("error", reject);
  });
  process.env.SNMP_DEVICES_JSON = JSON.stringify([
    { id: "local-agent-test", name: "Simulated switch", host: "127.0.0.1", port },
  ]);
  process.env.SNMP_COMMUNITY = community;
  process.env.SNMP_POLL_INTERVAL_MS = String(pollIntervalMs);
  process.env.SNMP_REQUEST_TIMEOUT_MS = "500";

  try {
    const first = await getLanTopologySnapshot();
    assert.equal(first.status, "ONLINE");
    assert.equal(first.devices[0]?.status, "ONLINE");
    assert.equal(first.devices[0]?.systemName, "simulated-switch");
    assert.equal(first.devices[0]?.description, "Local SNMP test agent");
    assert.equal(first.devices[0]?.uptimeSeconds, 1_234);
    assert.equal(first.devices[0]?.interfaceWarning, null);
    assert.deepEqual(first.devices[0]?.interfaces, [{
      index: 1,
      name: "eth0",
      status: "UP",
      receiveBytesPerSecond: 0,
      transmitBytesPerSecond: 0,
    }]);

    await waitForTestInterval(pollIntervalMs + 50);
    mib.setTableSingleCell("testIfXTable", 6, [1], encodeCounter64(51_000n));
    mib.setTableSingleCell("testIfXTable", 10, [1], encodeCounter64(77_000n));
    const second = await getLanTopologySnapshot();

    assert.equal(second.status, "ONLINE");
    assert.ok((second.devices[0]?.interfaces[0]?.receiveBytesPerSecond ?? 0) > 0);
    assert.ok((second.devices[0]?.interfaces[0]?.transmitBytesPerSecond ?? 0) > 0);
    assert.equal(JSON.stringify(second).includes(community), false);
  } finally {
    await new Promise<void>(resolve => agent.close(() => resolve()));
    if (originalEnvironment.devices === undefined) delete process.env.SNMP_DEVICES_JSON;
    else process.env.SNMP_DEVICES_JSON = originalEnvironment.devices;
    if (originalEnvironment.community === undefined) delete process.env.SNMP_COMMUNITY;
    else process.env.SNMP_COMMUNITY = originalEnvironment.community;
    if (originalEnvironment.interval === undefined) delete process.env.SNMP_POLL_INTERVAL_MS;
    else process.env.SNMP_POLL_INTERVAL_MS = originalEnvironment.interval;
    if (originalEnvironment.timeout === undefined) delete process.env.SNMP_REQUEST_TIMEOUT_MS;
    else process.env.SNMP_REQUEST_TIMEOUT_MS = originalEnvironment.timeout;
  }
});
