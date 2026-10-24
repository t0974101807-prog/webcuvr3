import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLanTopologyDemoSnapshot,
  isLanTopologyDemoLinkConnected,
  toggleLanTopologyDemoDevice,
  toggleLanTopologyDemoInterface,
} from "./LanTopologyDemo";

test("demo snapshot shows an online router connected to an online switch", () => {
  const snapshot = createLanTopologyDemoSnapshot();

  assert.equal(snapshot.status, "ONLINE");
  assert.equal(snapshot.devices.length, 2);
  assert.deepEqual(snapshot.links, [{
    parentId: "demo-router",
    childId: "demo-switch",
    parentInterfaceIndex: 2,
    childInterfaceIndex: 1,
  }]);
});

test("demo link is disconnected when either endpoint uplink is down", () => {
  const snapshot = createLanTopologyDemoSnapshot();
  const link = snapshot.links[0]!;

  assert.equal(isLanTopologyDemoLinkConnected(snapshot, link), true);
  const routerLinkDown = toggleLanTopologyDemoInterface(snapshot, "demo-router", 2);
  assert.equal(isLanTopologyDemoLinkConnected(routerLinkDown, link), false);
  const switchLinkDown = toggleLanTopologyDemoInterface(snapshot, "demo-switch", 1);
  assert.equal(isLanTopologyDemoLinkConnected(switchLinkDown, link), false);
  const routerLinkRestored = toggleLanTopologyDemoInterface(routerLinkDown, "demo-router", 2);
  assert.equal(isLanTopologyDemoLinkConnected(routerLinkRestored, link), true);
});

test("taking a demo device offline updates its status and aggregate traffic", () => {
  const snapshot = toggleLanTopologyDemoDevice(createLanTopologyDemoSnapshot(), "demo-switch");
  const device = snapshot.devices.find(({ id }) => id === "demo-switch");

  assert.equal(device?.status, "OFFLINE");
  assert.equal(device?.errorCode, "DEVICE_UNREACHABLE");
  assert.equal(device?.receiveBytesPerSecond, 0);
  assert.equal(device?.interfaces.every((networkInterface) =>
    networkInterface.receiveBytesPerSecond === 0 && networkInterface.transmitBytesPerSecond === 0), true);
  assert.equal(snapshot.status, "DEGRADED");
});

test("bringing a demo device back online restores its sample data", () => {
  const offline = toggleLanTopologyDemoDevice(createLanTopologyDemoSnapshot(), "demo-switch");
  const online = toggleLanTopologyDemoDevice(offline, "demo-switch");
  const device = online.devices.find(({ id }) => id === "demo-switch");

  assert.equal(device?.status, "ONLINE");
  assert.equal(device?.errorCode, null);
  assert.equal(device?.receiveBytesPerSecond, 400_000);
  assert.equal(online.status, "ONLINE");
});

test("taking a demo interface down updates its status and device traffic", () => {
  const snapshot = toggleLanTopologyDemoInterface(createLanTopologyDemoSnapshot(), "demo-switch", 2);
  const device = snapshot.devices.find(({ id }) => id === "demo-switch");
  const networkInterface = device?.interfaces.find(({ index }) => index === 2);

  assert.equal(networkInterface?.status, "DOWN");
  assert.equal(networkInterface?.receiveBytesPerSecond, 0);
  assert.equal(device?.receiveBytesPerSecond, 352_000);
  assert.equal(device?.transmitBytesPerSecond, 448_000);
  assert.equal(snapshot.status, "ONLINE");
});

test("bringing a demo interface up restores its sample traffic", () => {
  const offline = toggleLanTopologyDemoInterface(createLanTopologyDemoSnapshot(), "demo-switch", 2);
  const online = toggleLanTopologyDemoInterface(offline, "demo-switch", 2);
  const device = online.devices.find(({ id }) => id === "demo-switch");
  const networkInterface = device?.interfaces.find(({ index }) => index === 2);

  assert.equal(networkInterface?.status, "UP");
  assert.equal(networkInterface?.receiveBytesPerSecond, 48_000);
  assert.equal(device?.receiveBytesPerSecond, 400_000);
  assert.equal(device?.transmitBytesPerSecond, 480_000);
});

test("enabling a demo interface that starts down changes its status to up", () => {
  const snapshot = toggleLanTopologyDemoInterface(createLanTopologyDemoSnapshot(), "demo-router", 3);
  const networkInterface = snapshot.devices
    .find(({ id }) => id === "demo-router")
    ?.interfaces.find(({ index }) => index === 3);

  assert.equal(networkInterface?.status, "UP");
  assert.equal(networkInterface?.receiveBytesPerSecond, 0);
  assert.equal(networkInterface?.transmitBytesPerSecond, 0);
});

test("toggling an unknown demo device reports an explicit error", () => {
  assert.throws(
    () => toggleLanTopologyDemoDevice(createLanTopologyDemoSnapshot(), "missing-device"),
    /Demo device was not found/,
  );
});

test("toggling an unknown demo interface reports an explicit error", () => {
  assert.throws(
    () => toggleLanTopologyDemoInterface(createLanTopologyDemoSnapshot(), "demo-switch", 99),
    /Demo interface was not found/,
  );
});
