import assert from "node:assert/strict";
import test from "node:test";
import {
  getCallCenterGatewayStatus,
  getCallCenterGatewayStatusLabel
} from "./callCenterGatewayStatus";

test("reports a configured gateway without claiming it is connected", () => {
  assert.equal(
    getCallCenterGatewayStatus({ configured: true, mode: "gateway" }),
    "configured"
  );
});

test("distinguishes simulation, unconfigured, and invalid status responses", () => {
  assert.equal(
    getCallCenterGatewayStatus({ configured: false, simulationEnabled: true, mode: "simulation" }),
    "simulation"
  );
  assert.equal(
    getCallCenterGatewayStatus({ configured: false, simulationEnabled: false, mode: "unconfigured" }),
    "unconfigured"
  );
  assert.equal(getCallCenterGatewayStatus({ configured: true, mode: "unconfigured" }), "unknown");
});

test("uses truthful localized labels for gateway status", () => {
  assert.equal(getCallCenterGatewayStatusLabel("configured", "vi"), "Đã cấu hình");
  assert.equal(getCallCenterGatewayStatusLabel("simulation", "vi"), "Đang mô phỏng");
  assert.equal(getCallCenterGatewayStatusLabel("unconfigured", "vi"), "Chưa cấu hình");
  assert.equal(getCallCenterGatewayStatusLabel("unknown", "vi"), "Không xác định");
  assert.equal(getCallCenterGatewayStatusLabel("unconfigured", "en"), "Not configured");
});
