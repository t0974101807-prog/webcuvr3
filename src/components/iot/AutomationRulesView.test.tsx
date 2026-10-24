import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import type { AutomationRule } from "../../types/iot";
import { AutomationRulesView } from "./AutomationRulesView";

const rule: AutomationRule = {
  id: "R-01",
  name: "Bật đèn khi có người",
  triggerDevice: "sensor-1",
  triggerParam: "occupancy",
  operator: "=",
  triggerValue: "1",
  actionDevice: "relay-1",
  actionCommand: "POWER_ON",
  active: true,
};

test("renders an actionable empty state when there are no automation rules", () => {
  const markup = renderToStaticMarkup(
    <AutomationRulesView
      rules={[]}
      onAdd={() => {}}
      onExecute={() => {}}
      onEdit={() => {}}
      onDuplicate={() => {}}
      onDelete={() => {}}
      onToggle={() => {}}
    />,
  );

  assert.match(markup, /Chưa có kịch bản tự động nào được thiết lập/);
  assert.match(markup, /Thêm kịch bản mới/);
  assert.match(markup, /whitespace-nowrap shrink-0/);
});

test("exposes descriptive accessible names for rule actions and its enabled state", () => {
  const markup = renderToStaticMarkup(
    <AutomationRulesView
      rules={[rule]}
      onAdd={() => {}}
      onExecute={() => {}}
      onEdit={() => {}}
      onDuplicate={() => {}}
      onDelete={() => {}}
      onToggle={() => {}}
    />,
  );

  assert.match(markup, /Bật đèn khi có người/);
  assert.match(markup, /aria-label="Chạy thử kịch bản Bật đèn khi có người"/);
  assert.match(markup, /aria-label="Chỉnh sửa kịch bản Bật đèn khi có người"/);
  assert.match(markup, /aria-label="Sao chép kịch bản Bật đèn khi có người"/);
  assert.match(markup, /aria-label="Xóa kịch bản Bật đèn khi có người"/);
  assert.match(markup, /role="switch" aria-label="Bật kịch bản Bật đèn khi có người" aria-checked="true"/);
});
