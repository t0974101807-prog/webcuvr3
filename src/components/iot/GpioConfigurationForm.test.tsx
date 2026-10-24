import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import type { GpioConfigurationForm as GpioConfiguration } from "./gpioConfig";
import { GpioConfigurationForm } from "./GpioConfigurationForm";

test("shows the GPIO mode dictated by the selected pin type and requires a device before saving", () => {
  const form: GpioConfiguration = {
    pin: "4",
    type: "temperature",
    name: "Nhiệt độ phòng",
    mode: "INPUT",
  };
  const markup = renderToStaticMarkup(
    <GpioConfigurationForm
      deviceSelected={false}
      form={form}
      onChange={() => {}}
      onSubmit={() => {}}
    />,
  );

  assert.match(markup, /Chế độ Mode \(theo loại\)/);
  assert.match(markup, /<select[^>]*disabled=""[^>]*><option value="OUTPUT">OUTPUT \(Điều khiển\/Relay\)<\/option><option value="INPUT" selected="">INPUT \(Cảm biến\/Nút bấm\)<\/option><\/select>/);
  assert.match(markup, /Chọn thiết bị đã đăng ký để lưu cấu hình GPIO/);
  assert.match(markup, /<button[^>]*disabled=""[^>]*>Lưu mapping GPIO<\/button>/);
});
