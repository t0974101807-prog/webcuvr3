import assert from "node:assert/strict";
import { test } from "node:test";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import {
  isOpenMausBotConfigured,
  OpenMausBotMcpError,
  OpenMausBotMcpService,
} from "./openMausBotMcp";

const sampleTool = {
  name: "send_bot_message",
  description: "Send work to a bot.",
  inputSchema: {
    type: "object",
    properties: { bot_id: { type: "string" }, message: { type: "string" } },
    required: ["bot_id", "message"],
  },
} satisfies Tool;

function createService(toolResult: unknown = { content: [{ type: "text", text: "Queued." }] }) {
  const calls: Array<{ name: string; arguments?: Record<string, unknown> }> = [];
  const client: {
    listTools(): Promise<{ tools: Tool[] }>;
    callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
    close(): Promise<void>;
    onclose?: () => void;
  } = {
    listTools: async () => ({ tools: [sampleTool] }),
    callTool: async (params: { name: string; arguments?: Record<string, unknown> }) => {
      calls.push(params);
      return toolResult;
    },
    close: async () => undefined,
  };
  return {
    calls,
    client,
    service: new OpenMausBotMcpService(async () => client, () => true),
  };
}

test("supports local discovery and secure explicit OpenMausBot endpoints", () => {
  assert.equal(isOpenMausBotConfigured({ OPENMAUSBOT_MCP_COMMAND: "openmausbot" }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "http://127.0.0.1:8799",
  }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OMB_PORT: "18799",
  }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "http://openmausbot.example.test",
  }), false);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "https://user:password@openmausbot.example.test",
  }), false);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "https://localhost",
  }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_TOKEN: "test-token",
  }), false);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_TOKEN: "test-token",
    OMB_PORT: "18799",
  }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OMB_PORT: "70000",
  }), false);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "https://openmausbot.example.test",
  }), true);
  assert.equal(isOpenMausBotConfigured({
    OPENMAUSBOT_MCP_COMMAND: "openmausbot",
    OPENMAUSBOT_URL: "https://openmausbot.example.test/path",
  }), false);
});

test("lists OpenMausBot tools through the injected MCP client", async () => {
  const { service } = createService();
  const tools = await service.listTools();

  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, "send_bot_message");
  assert.match(tools[0].description || "", /Send work/);
});

test("clears connected status when the MCP transport closes", async () => {
  const { client, service } = createService();
  await service.listTools();
  assert.equal(service.getStatus().connected, true);

  client.onclose?.();
  assert.equal(service.getStatus().connected, false);
});

test("requires a one-time confirmation bound to actor, tool, and exact arguments", async () => {
  const { calls, service } = createService();
  const args = { bot_id: "bot-1", message: "Review this draft." };
  const prepared = await service.prepareToolCall({
    actor: "admin@example.test",
    toolName: "send_bot_message",
    args,
  });

  await assert.rejects(
    service.executeToolCall({
      actor: "other@example.test",
      toolName: "send_bot_message",
      args,
      confirmationToken: prepared.token,
    }),
    (error: unknown) => error instanceof OpenMausBotMcpError && error.code === "CONFIRMATION_REQUIRED",
  );
  await assert.rejects(
    service.executeToolCall({
      actor: "admin@example.test",
      toolName: "send_bot_message",
      args: { ...args, message: "Different message." },
      confirmationToken: prepared.token,
    }),
    (error: unknown) => error instanceof OpenMausBotMcpError && error.code === "CONFIRMATION_REQUIRED",
  );

  const result = await service.executeToolCall({
    actor: "admin@example.test",
    toolName: "send_bot_message",
    args,
    confirmationToken: prepared.token,
  });
  assert.deepEqual(result, { content: [{ type: "text", text: "Queued." }] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "send_bot_message");

  await assert.rejects(
    service.executeToolCall({
      actor: "admin@example.test",
      toolName: "send_bot_message",
      args,
      confirmationToken: prepared.token,
    }),
    (error: unknown) => error instanceof OpenMausBotMcpError && error.code === "CONFIRMATION_REQUIRED",
  );
});

test("reports MCP tool errors instead of treating them as successful execution", async () => {
  const { calls, service } = createService({
    content: [{ type: "text", text: "Pairing is required." }],
    isError: true,
  });
  const args = { bot_id: "bot-1", text: "Run a bounded smoke test." };
  const prepared = await service.prepareToolCall({
    actor: "admin@example.test",
    toolName: "send_bot_message",
    args,
  });

  await assert.rejects(
    service.executeToolCall({
      actor: "admin@example.test",
      toolName: "send_bot_message",
      args,
      confirmationToken: prepared.token,
    }),
    (error: unknown) => error instanceof OpenMausBotMcpError
      && error.code === "TOOL_EXECUTION_FAILED"
      && error.statusCode === 502,
  );
  assert.equal(calls.length, 1);
});

test("rejects tool calls that the connected server does not expose", async () => {
  const { calls, service } = createService();
  await assert.rejects(
    service.prepareToolCall({
      actor: "admin@example.test",
      toolName: "delete_everything",
      args: {},
    }),
    (error: unknown) => error instanceof OpenMausBotMcpError && error.code === "TOOL_NOT_FOUND",
  );
  assert.equal(calls.length, 0);
});
