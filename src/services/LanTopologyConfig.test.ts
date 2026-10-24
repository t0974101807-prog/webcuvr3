import assert from "node:assert/strict";
import { test } from "node:test";
import { readLanMonitorConfig } from "./LanTopologyConfig";

test("network monitoring stays disabled until a device and SNMP community are configured", () => {
  assert.deepEqual(
    readLanMonitorConfig({ SNMP_DEVICES_JSON: "[]", SNMP_COMMUNITY: "" }),
    { enabled: false, devices: [], community: null, pollIntervalMs: 15000, requestTimeoutMs: 2500 },
  );
});

test("network monitoring parses configured devices without changing the topology", () => {
  assert.deepEqual(
    readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: JSON.stringify([
        { id: "router", name: "Internet router", host: "192.168.10.1" },
        { id: "core-switch", name: "Core switch", host: "192.168.10.2", parentId: "router" },
      ]),
    }),
    {
      enabled: true,
      community: "office-read-only",
      devices: [
        { id: "router", name: "Internet router", host: "192.168.10.1", port: 161, parentId: null },
        { id: "core-switch", name: "Core switch", host: "192.168.10.2", port: 161, parentId: "router" },
      ],
      pollIntervalMs: 15000,
      requestTimeoutMs: 2500,
    },
  );
});

test("network monitoring requires SNMP credentials for configured devices", () => {
  assert.throws(
    () => readLanMonitorConfig({ SNMP_DEVICES_JSON: '[{"id":"router","name":"Router","host":"192.168.10.1"}]' }),
    /SNMP_COMMUNITY/,
  );
});

test("network monitoring rejects hostnames and malformed device addresses", () => {
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: '[{"id":"router","name":"Router","host":"router.local"}]',
    }),
    /valid IP address/,
  );
});

test("network monitoring only sends SNMP credentials to private LAN addresses or loopback", () => {
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: '[{"id":"router","name":"Router","host":"8.8.8.8"}]',
    }),
    /private LAN IP address/,
  );
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: '[{"id":"metadata","name":"Metadata endpoint","host":"169.254.169.254"}]',
    }),
    /private LAN IP address/,
  );
});

test("network monitoring rejects unknown parents and cyclic topologies", () => {
  const community = "office-read-only";
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: community,
      SNMP_DEVICES_JSON: '[{"id":"switch","name":"Switch","host":"192.168.10.2","parentId":"missing"}]',
    }),
    /parentId/,
  );
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: community,
      SNMP_DEVICES_JSON: JSON.stringify([
        { id: "router", name: "Router", host: "192.168.10.1", parentId: "switch" },
        { id: "switch", name: "Switch", host: "192.168.10.2", parentId: "router" },
      ]),
    }),
    /cycle/,
  );
});

test("network monitoring rejects duplicate identifiers and unsafe SNMP settings", () => {
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: JSON.stringify([
        { id: "router", name: "Router", host: "192.168.10.1" },
        { id: "router", name: "Backup router", host: "192.168.10.2" },
      ]),
    }),
    /unique/,
  );
  assert.throws(
    () => readLanMonitorConfig({
      SNMP_COMMUNITY: "office-read-only",
      SNMP_DEVICES_JSON: '[{"id":"router","name":"Router","host":"192.168.10.1","port":70000}]',
    }),
    /port/,
  );
});
