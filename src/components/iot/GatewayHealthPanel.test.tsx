import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { GatewayHealthPanel } from "./GatewayHealthPanel";

test("gateway health does not present unmeasured hardware metrics as live data", () => {
  const markup = renderToStaticMarkup(<GatewayHealthPanel language="vi" />);

  assert.match(markup, /CPU Gateway/);
  assert.match(markup, /Dung lượng RAM/);
  assert.match(markup, /Truyền tải MQTT/);
  assert.match(markup, /Thời gian chạy liên tục/);
  assert.equal((markup.match(/Chưa có dữ liệu/g) ?? []).length, 4);
  assert.match(markup, /chưa cung cấp API thu thập/i);
  assert.doesNotMatch(markup, /32%|48%|1,250|12 ngày, 4 giờ/);
});
