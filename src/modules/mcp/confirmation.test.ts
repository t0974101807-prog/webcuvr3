import assert from "node:assert/strict";
import { test } from "node:test";
import { consumeMcpConfirmation, issueMcpConfirmation } from "./confirmation";

test("MCP confirmation is actor, tool, and arguments bound and one-time use", () => {
  const args = { device_id: "device-42", state: "OFF" };
  const issued = issueMcpConfirmation({ actor: "lawyer@example.test", tool: "set_relay", args });
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "other@example.test", tool: "set_relay", args }), false);
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "lawyer@example.test", tool: "restart_device", args }), false);
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "lawyer@example.test", tool: "set_relay", args: { ...args, state: "ON" } }), false);
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "lawyer@example.test", tool: "set_relay", args }), true);
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "lawyer@example.test", tool: "set_relay", args }), false);
});

test("confirmation binding ignores confirmation metadata but not operation parameters", () => {
  const args = { device_id: "device-43", confirmed: false };
  const issued = issueMcpConfirmation({ actor: "admin@example.test", tool: "remove_device", args });
  assert.equal(consumeMcpConfirmation({ token: issued.token, actor: "admin@example.test", tool: "remove_device", args: { device_id: "device-43", confirmationToken: issued.token } }), true);
});
