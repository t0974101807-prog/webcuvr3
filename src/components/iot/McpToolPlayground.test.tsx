import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { McpToolPlayground } from "./McpToolPlayground";

const tool = {
  name: "discover_devices",
  category: "DEVICE",
  description: "Discover registered devices.",
  requiredPermission: "VIEW",
  dangerous: false,
};

const renderPlayground = (props: Partial<React.ComponentProps<typeof McpToolPlayground>> = {}) =>
  renderToStaticMarkup(
    <McpToolPlayground
      tools={[tool]}
      selectedTool={tool.name}
      argumentsJson="{}"
      executing={false}
      simulateFault={false}
      result={null}
      onToolChange={() => {}}
      onArgumentsChange={() => {}}
      onSimulateFaultChange={() => {}}
      onExecute={() => {}}
      {...props}
    />,
  );

test("disables execution and explains why when there are no MCP tools", () => {
  const markup = renderPlayground({ tools: [], selectedTool: "" });
  assert.match(markup, /Chưa tải được danh sách công cụ MCP/);
  assert.match(markup, /button[^>]*disabled=""/);
});

test("shows an accessible validation error and prevents execution for malformed JSON", () => {
  const markup = renderPlayground({ argumentsJson: "{bad json" });
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Đối số phải là JSON hợp lệ/);
  assert.match(markup, /button[^>]*disabled=""/);
});

test("exposes the connection-fault simulator as a labeled toggle", () => {
  const markup = renderPlayground({ simulateFault: true });
  assert.match(markup, /role="switch"[^>]*aria-checked="true"/);
  assert.match(markup, /aria-label="Giả lập lỗi kết nối MCP"/);
});
