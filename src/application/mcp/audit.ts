import db from "../../db/database";

export function logMcpAudit(
  userEmail: string,
  aiAgent: string,
  toolName: string,
  deviceId: string | null,
  command: string,
  result: string,
  success: boolean,
) {
  try {
    db.prepare(`
      INSERT INTO mcp_audit_logs (user_email, ai_agent, mcp_tool, device_id, command, result, success)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userEmail || "anonymous", aiAgent || "Gemini-IoT-Agent", toolName, deviceId, command, result, success ? 1 : 0);
  } catch (error) {
    console.warn("Could not log MCP Audit:", error);
  }
}
