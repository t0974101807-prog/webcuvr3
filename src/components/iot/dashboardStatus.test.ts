import assert from "node:assert/strict";
import test from "node:test";
import { getIotDashboardIndicators } from "./dashboardStatus";

test("does not claim a gateway is connected before the device API responds", () => {
  const indicators = getIotDashboardIndicators([], "checking");

  assert.deepEqual(indicators.gateway, { label: "CHECKING", connection: "unknown" });
  assert.deepEqual(indicators.api, { label: "CHECKING", connection: "unknown" });
});

test("reports the gateway offline when the responding API has no online device", () => {
  const indicators = getIotDashboardIndicators([
    { status: "offline" },
    { status: "warning" }
  ], "responding");

  assert.deepEqual(indicators.gateway, { label: "NO DEVICE ONLINE", connection: "offline" });
  assert.deepEqual(indicators.api, { label: "RESPONDING", connection: "online" });
});

test("reports an online gateway only when a responding API returns an online device", () => {
  const indicators = getIotDashboardIndicators([
    { status: "offline" },
    { status: "ONLINE" }
  ], "responding");

  assert.deepEqual(indicators.gateway, { label: "ONLINE", connection: "online" });
});

test("keeps unverified services neutral instead of presenting hardcoded healthy states", () => {
  const indicators = getIotDashboardIndicators([], "unverified");

  assert.deepEqual(indicators.mqtt, { label: "NOT VERIFIED", connection: "unknown" });
  assert.deepEqual(indicators.database, { label: "NOT VERIFIED", connection: "unknown" });
  assert.deepEqual(indicators.ai, { label: "NOT VERIFIED", connection: "unknown" });
  assert.deepEqual(indicators.gateway, { label: "NOT VERIFIED", connection: "unknown" });
});

test("distinguishes a responding API with no registered devices", () => {
  const indicators = getIotDashboardIndicators([], "responding");

  assert.deepEqual(indicators.gateway, { label: "NO DEVICES", connection: "unknown" });
});

test("reports MQTT as unconfigured until the broker URL is provided", () => {
  const indicators = getIotDashboardIndicators([], "responding", "not_configured");

  assert.deepEqual(indicators.mqtt, { label: "NOT CONFIGURED", connection: "unknown" });
});

test("reports MQTT connected only when the backend confirms a broker connection", () => {
  const indicators = getIotDashboardIndicators([], "responding", "connected");

  assert.deepEqual(indicators.mqtt, { label: "CONNECTED", connection: "online" });
});
