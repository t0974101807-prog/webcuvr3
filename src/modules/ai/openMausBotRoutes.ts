import { Router } from "express";
import { requireRoles } from "../../middleware/auth";
import { logMcpAudit } from "../../application/mcp/audit";
import { OpenMausBotMcpError, openMausBotMcpService } from "./openMausBotMcp";

export const openMausBotRoutes = Router();

function getActor(req: any) {
  const actor = req.user || req.session?.user;
  return { actor, email: actor?.email || actor?.username || String(actor?.id || "") };
}

function respondError(res: any, error: unknown) {
  if (error instanceof OpenMausBotMcpError) {
    return res.status(error.statusCode).json({ success: false, code: error.code, error: error.message });
  }
  console.error("[OpenMausBot MCP] Request failed:", error);
  return res.status(502).json({
    success: false,
    code: "MCP_REQUEST_FAILED",
    error: "OpenMausBot MCP request failed. Check the server logs and connection status.",
  });
}

openMausBotRoutes.get("/openmausbot/status", requireRoles("admin", "director"), (_req, res) => {
  res.json({ success: true, ...openMausBotMcpService.getStatus() });
});

openMausBotRoutes.post("/openmausbot/disconnect", requireRoles("admin", "director"), async (_req, res) => {
  try {
    await openMausBotMcpService.close();
    return res.json({ success: true, ...openMausBotMcpService.getStatus() });
  } catch (error) {
    return respondError(res, error);
  }
});

openMausBotRoutes.get("/openmausbot/tools", requireRoles("admin", "director"), async (_req, res) => {
  try {
    return res.json({ success: true, tools: await openMausBotMcpService.listTools() });
  } catch (error) {
    return respondError(res, error);
  }
});

openMausBotRoutes.post("/openmausbot/prepare", requireRoles("admin", "director"), async (req, res) => {
  const { email } = getActor(req);
  const { toolName, args } = req.body || {};
  if (!email || typeof toolName !== "string" || !toolName.trim() || !args || typeof args !== "object" || Array.isArray(args)) {
    return res.status(400).json({ success: false, code: "INVALID_REQUEST", error: "toolName and an object-valued args field are required." });
  }
  try {
    return res.json({ success: true, ...await openMausBotMcpService.prepareToolCall({ actor: email, toolName: toolName.trim(), args }) });
  } catch (error) {
    return respondError(res, error);
  }
});

openMausBotRoutes.post("/openmausbot/execute", requireRoles("admin", "director"), async (req, res) => {
  const { email } = getActor(req);
  const { toolName, args, confirmationToken } = req.body || {};
  if (!email || typeof toolName !== "string" || !toolName.trim() || !args || typeof args !== "object" || Array.isArray(args) || typeof confirmationToken !== "string" || !confirmationToken) {
    return res.status(400).json({ success: false, code: "INVALID_REQUEST", error: "toolName, object-valued args, and confirmationToken are required." });
  }
  try {
    const result = await openMausBotMcpService.executeToolCall({ actor: email, toolName: toolName.trim(), args, confirmationToken });
    logMcpAudit(email, "LegalOS-OpenMausBot", `openmausbot:${toolName.trim()}`, null, JSON.stringify({ argumentKeys: Object.keys(args) }), JSON.stringify({ success: true }), true);
    return res.json({ success: true, result });
  } catch (error) {
    logMcpAudit(email, "LegalOS-OpenMausBot", `openmausbot:${toolName.trim()}`, null, JSON.stringify({ argumentKeys: Object.keys(args) }), JSON.stringify({ success: false, code: error instanceof OpenMausBotMcpError ? error.code : "MCP_REQUEST_FAILED" }), false);
    return respondError(res, error);
  }
});
