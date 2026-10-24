import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canControlGpioRelay,
  extractGpioPinConfigs,
  getGpioModeForType,
  toGpioConfigurationArgs,
} from "./gpioConfig";

test("reads configured GPIO from the MCP gpio_list response and retains its actual state", () => {
  const pins = extractGpioPinConfigs({
    success: true,
    device_id: "ESP-01",
    count: 1,
    gpio_list: [{
      pin: 4,
      type: "relay",
      name: "Đèn phòng họp",
      mode: "OUTPUT",
      readable: true,
      writable: true,
      current_value: "OFF",
    }],
  });

  assert.deepEqual(pins, [{
    pin: 4,
    type: "relay",
    name: "Đèn phòng họp",
    mode: "OUTPUT",
    readable: true,
    writable: true,
    current_value: "OFF",
  }]);
});

test("converts GPIO form input into the integer and supported type expected by MCP", () => {
  assert.deepEqual(toGpioConfigurationArgs("ESP-01", {
    pin: "25",
    type: "relay",
    name: "Đèn phòng họp",
    mode: "INPUT",
  }), {
    device_id: "ESP-01",
    pin: 25,
    type: "relay",
    name: "Đèn phòng họp",
    mode: "OUTPUT",
  });
});

test("derives the only GPIO mode supported by each pin type", () => {
  for (const type of ["temperature", "humidity", "motion", "light", "digital_input"] as const) {
    assert.equal(getGpioModeForType(type), "INPUT");
  }
  for (const type of ["relay", "pwm", "digital_output"] as const) {
    assert.equal(getGpioModeForType(type), "OUTPUT");
  }
});

test("allows relay control only for writable relays on online devices with a connected MQTT transport", () => {
  const relay = { type: "relay" as const, writable: true };
  assert.equal(canControlGpioRelay(relay, true, true), true);
  assert.equal(canControlGpioRelay(relay, false, true), false);
  assert.equal(canControlGpioRelay(relay, true, false), false);
  assert.equal(canControlGpioRelay({ type: "relay", writable: false }, true, true), false);
  assert.equal(canControlGpioRelay({ type: "temperature", writable: true }, true, true), false);
});

test("rejects malformed GPIO response and invalid configuration input", () => {
  assert.equal(extractGpioPinConfigs({ success: true, data: "not an array" }), null);
  assert.throws(
    () => toGpioConfigurationArgs("ESP-01", {
      pin: "2.5",
      type: "relay",
      name: "Relay",
      mode: "OUTPUT",
    }),
    /mã GPIO/,
  );
});
