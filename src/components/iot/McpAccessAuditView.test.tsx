import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { McpAccessAuditView } from "./McpAccessAuditView";

test("renders the current MCP permission matrix and recent audit outcomes", () => {
  const markup = renderToStaticMarkup(
    <McpAccessAuditView
      permissions={[{
        id: 1,
        role: "admin",
        permission: "CONTROL",
      }]}
      auditLogs={[{
        id: 22,
        timestamp: "2026-10-20T01:00:00.000Z",
        user_email: "staff@example.test",
        ai_agent: "Gateway",
        mcp_tool: "set_relay",
        command: "{\"state\":\"on\"}",
        result: "Relay state acknowledged.",
        success: 1,
      }]}
    />,
  );

  assert.match(markup, /Bảng Phân Quyền MCP Tool Quyền Thực Tế/);
  assert.match(markup, /CONTROL/);
  assert.match(markup, /staff@example\.test/);
  assert.match(markup, /set_relay/);
  assert.match(markup, /SUCCESS/);
});

test("shows explicit empty states when permissions and audit history have not loaded", () => {
  const markup = renderToStaticMarkup(<McpAccessAuditView permissions={[]} auditLogs={[]} />);

  assert.match(markup, /Chưa có dữ liệu phân quyền MCP/);
  assert.match(markup, /Chưa ghi nhận hoạt động thực thi nào/);
});
