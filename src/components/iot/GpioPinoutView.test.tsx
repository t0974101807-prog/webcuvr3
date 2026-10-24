import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import type { GpioPinConfig } from "./gpioConfig";
import { GpioPinoutView } from "./GpioPinoutView";

const device = {
  id: "esp-1",
  name: "Gateway phòng họp",
  device_type: "esp32",
  status: "online",
};

const relay: GpioPinConfig = {
  pin: 4,
  type: "relay",
  name: "Đèn phòng họp",
  mode: "OUTPUT",
  current_value: "OFF",
  readable: true,
  writable: true,
};

test("disables relay control and explains why when MQTT is not connected", () => {
  const markup = renderToStaticMarkup(
    <GpioPinoutView
      devices={[device]}
      selectedDeviceId={device.id}
      pins={[relay]}
      error=""
      mqttConnected={false}
      onDeviceChange={() => {}}
      onSetRelay={async () => {}}
    />,
  );

  assert.match(markup, /button[^>]*disabled=""/);
  assert.match(markup, /Điều khiển chỉ khả dụng khi thiết bị online, MQTT đã kết nối và chân GPIO có quyền ghi/i);
  assert.match(markup, /aria-label="Bật Đèn phòng họp"/);
});

test("shows an explicit empty state when the selected device has no GPIO mapping", () => {
  const markup = renderToStaticMarkup(
    <GpioPinoutView
      devices={[device]}
      selectedDeviceId={device.id}
      pins={[]}
      error=""
      mqttConnected
      onDeviceChange={() => {}}
      onSetRelay={async () => {}}
    />,
  );

  assert.match(markup, /Chưa cấu hình chân GPIO nào cho thiết bị/);
});
