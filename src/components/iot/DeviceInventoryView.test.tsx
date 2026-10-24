import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { DeviceInventoryView } from "./DeviceInventoryView";

test("device inventory renders one table with persisted status and truthful missing values", () => {
  const markup = renderToStaticMarkup(
    <DeviceInventoryView
      devices={[
        {
          id: "device-online",
          name: "Online sensor",
          mac_address: "00:11:22:33:44:55",
          ip_address: "192.168.1.20",
          location: "Reception",
          device_type: "weather_station",
          status: "online",
          last_seen: "2026-10-18T10:00:00.000Z",
        },
        {
          id: "device-offline",
          name: "Offline sensor",
          mac_address: "",
          ip_address: "",
          location: "",
          device_type: "weather_station",
          status: "offline",
          last_seen: null,
        },
      ]}
      onAddDevice={() => {}}
      onEditDevice={() => {}}
      onCreateRule={() => {}}
      onDeleteDevice={() => {}}
    />,
  );

  assert.equal((markup.match(/<table\b/g) ?? []).length, 1);
  assert.match(markup, />ONLINE</);
  assert.match(markup, />OFFLINE</);
  assert.match(markup, /Chưa ghi nhận/);
  assert.doesNotMatch(markup, /192\.168\.1\.X/);
});
