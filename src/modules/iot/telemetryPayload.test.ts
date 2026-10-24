import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeTelemetryPayload } from "./telemetryPayload";

test("preserves real zero readings instead of substituting demo defaults", () => {
  const result = normalizeTelemetryPayload({
    device_id: "sensor-1",
    temperature: 0,
    humidity: 0,
    air_quality: 0,
    pressure: 1000,
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.temperature, 0);
    assert.equal(result.data.humidity, 0);
    assert.equal(result.data.air_quality, 0);
  }
});

test("does not fabricate readings for fields the device did not send", () => {
  const result = normalizeTelemetryPayload({ device_id: "sensor-1", temperature: 22.5 });

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, { device_id: "sensor-1", temperature: 22.5 });
  }
});

test("rejects out-of-range values and malformed GPIO data", () => {
  assert.equal(normalizeTelemetryPayload({ device_id: "sensor-1", humidity: 101 }).success, false);
  assert.equal(normalizeTelemetryPayload({ device_id: "sensor-1", temperature: "NaN" }).success, false);
  assert.equal(normalizeTelemetryPayload({ device_id: "sensor-1", gpio: [{ pin: -1, value: 1 }] }).success, false);
});

test("normalizes valid GPIO sensor values without changing their value", () => {
  const result = normalizeTelemetryPayload({ device_id: "sensor-1", gpio: [{ pin: 4, value: 0 }] });

  assert.equal(result.success, true);
  if (result.success) assert.deepEqual(result.data.gpio, [{ pin: 4, value: 0 }]);
});