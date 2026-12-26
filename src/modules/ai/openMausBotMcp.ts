import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { consumeMcpConfirmation, issueMcpConfirmation } from "../../application/mcp/confirmation";

export type OpenMausBotTool = Pick<Tool, "name" | "inputSchema"> & Partial<Pick<Tool, "title" | "description">>;

type McpClient = {
  listTools(): Promise<{ tools: Tool[] }>;
  callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
  close(): Promise<void>;
  onclose?: () => void;
};

type Connector = () => Promise<McpClient>;

export class OpenMausBotMcpError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_CONFIGURED" | "INVALID_CONFIG" | "CONNECTION_FAILED" | "TOOL_NOT_FOUND" | "CONFIRMATION_REQUIRED" | "TOOL_EXECUTION_FAILED",
    readonly statusCode: number,
  ) {
    super(message);
    this.name = "OpenMausBotMcpError";
  }
}

function getOpenMausBotUrl(environment: NodeJS.ProcessEnv): URL | undefined {
  const rawUrl = String(environment.OPENMAUSBOT_URL || "").trim();
  if (!rawUrl) return undefined;

  try {
    const url = new URL(rawUrl);
    const isLoopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
    const isAllowedProtocol = url.protocol === "https:" || (url.protocol === "http:" && isLoopback);
    if (
      isAllowedProtocol
      && !url.username
      && !url.password
      && url.pathname === "/"
      && !url.search
      && !url.hash
    ) return url;
  } catch {
    return undefined;
  }
  return undefined;
}

function hasValidPort(environment: NodeJS.ProcessEnv): boolean {
  const rawPort = String(environment.OMB_PORT || "").trim();
  if (!rawPort) return true;
  const port = Number(rawPort);
  return /^\d{1,5}$/.test(rawPort) && Number.isInteger(port) && port > 0 && port <= 65_535;
}

export function isOpenMausBotConfigured(environment: NodeJS.ProcessEnv = process.env) {
  const command = String(environment.OPENMAUSBOT_MCP_COMMAND || "").trim();
  const rawUrl = String(environment.OPENMAUSBOT_URL || "").trim();
  const url = getOpenMausBotUrl(environment);
  const port = String(environment.OMB_PORT || "").trim();
  const token = String(environment.OPENMAUSBOT_TOKEN || "").trim();
  const hasExplicitEndpoint = Boolean(url || port);

  return Boolean(
    command
    && (!rawUrl || url)
    && hasValidPort(environment)
    && (!token || hasExplicitEndpoint),
  );
}

function readArgs(environment: NodeJS.ProcessEnv): string[] {
  const rawArgs = String(environment.OPENMAUSBOT_MCP_ARGS || '["mcp"]');
  let args: unknown;

  try {
    args = JSON.parse(rawArgs);
  } catch {
    throw new OpenMausBotMcpError(
      "OPENMAUSBOT_MCP_ARGS must be a JSON array of strings.",
      "INVALID_CONFIG",
      503,
    );
  }

  if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string" || arg.includes("\0")) || args.length > 32) {
    throw new OpenMausBotMcpError(
      "OPENMAUSBOT_MCP_ARGS must be an array of at most 32 strings.",
      "INVALID_CONFIG",
      503,
    );
  }
  return args;
}

function childEnvironment(environment: NodeJS.ProcessEnv): Record<string, string> {
  const inheritedKeys = [
    "PATH",
    "HOME",
    "USERPROFILE",
    "TMPDIR",
    "TEMP",
    "TMP",
    "LANG",
    "LC_ALL",
    "ELECTRON_RUN_AS_NODE",
    "OPENMAUSBOT_URL",
    "OPENMAUSBOT_TOKEN",
    "OMB_PORT",
    "OPENMAUSBOT_MCP_TIMEOUT_MS",
  ];

  return Object.fromEntries(
    inheritedKeys.flatMap((key) => environment[key] ? [[key, environment[key] as string]] : []),
  );
}

async function connectOpenMausBot(environment: NodeJS.ProcessEnv = process.env): Promise<McpClient> {
  const command = String(environment.OPENMAUSBOT_MCP_COMMAND || "").trim();
  if (!command) {
    throw new OpenMausBotMcpError(
      "OpenMausBot MCP is not configured. Set OPENMAUSBOT_MCP_COMMAND on the server.",
      "NOT_CONFIGURED",
      503,
    );
  }

  const rawUrl = String(environment.OPENMAUSBOT_URL || "").trim();
  if ((rawUrl && !getOpenMausBotUrl(environment)) || !hasValidPort(environment)) {
    throw new OpenMausBotMcpError(
      "Set OPENMAUSBOT_URL to an HTTPS origin or loopback HTTP origin, and use a valid OMB_PORT when provided.",
      "INVALID_CONFIG",
      503,
    );
  }
  if (
    String(environment.OPENMAUSBOT_TOKEN || "").trim()
    && !rawUrl
    && !String(environment.OMB_PORT || "").trim()
  ) {
    throw new OpenMausBotMcpError(
      "Set OPENMAUSBOT_URL or OMB_PORT when using OPENMAUSBOT_TOKEN.",
      "INVALID_CONFIG",
      503,
    );
  }

  const client = new Client({ name: "anh-duong-legalos", version: "1.0.0" }, { capabilities: {} });
  const transport = new StdioClientTransport({
    command,
    args: readArgs(environment),
    env: childEnvironment(environment),
    stderr: "pipe",
    ...(environment.OPENMAUSBOT_MCP_CWD ? { cwd: environment.OPENMAUSBOT_MCP_CWD } : {}),
  });

  try {
    await client.connect(transport);
    return client;
  } catch (error) {
    try {
      await transport.close();
    } catch (closeError) {
      console.warn("[OpenMausBot MCP] Could not close a failed transport:", closeError);
    }
    console.error("[OpenMausBot MCP] Connection failed:", error);
    throw new OpenMausBotMcpError(
      "Could not connect to the configured OpenMausBot MCP instance. Check the command, desktop status, and endpoint.",
      "CONNECTION_FAILED",
      502,
    );
  }
}

export class OpenMausBotMcpService {
  private client?: McpClient;
  private connecting?: Promise<McpClient>;

  constructor(
    private readonly connector: Connector = () => connectOpenMausBot(),
    private readonly configured: () => boolean = () => isOpenMausBotConfigured(),
  ) {}

  getStatus() {
    return {
      configured: this.configured(),
      connected: Boolean(this.client),
      transport: "stdio" as const,
      confirmationRequired: true as const,
    };
  }

  private async getClient(): Promise<McpClient> {
    if (!this.configured()) {
      throw new OpenMausBotMcpError(
        "OpenMausBot MCP is not configured. Set OPENMAUSBOT_MCP_COMMAND on the server.",
        "NOT_CONFIGURED",
        503,
      );
    }

    if (this.client) return this.client;
    if (!this.connecting) {
      this.connecting = this.connector()
        .then((client) => {
          this.client = client;
          client.onclose = () => {
            if (this.client === client) this.client = undefined;
          };
          return client;
        })
        .finally(() => {
          this.connecting = undefined;
        });
    }
    return this.connecting;
  }

  async listTools(): Promise<OpenMausBotTool[]> {
    const client = await this.getClient();
    const result = await client.listTools();
    return result.tools.map(({ name, title, description, inputSchema }) => ({
      name,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      inputSchema,
    }));
  }

  async prepareToolCall(input: {
    actor: string;
    toolName: string;
    args: Record<string, unknown>;
  }) {
    const tool = (await this.listTools()).find((candidate) => candidate.name === input.toolName);
    if (!tool) {
      throw new OpenMausBotMcpError(
        "The requested tool is not exposed by the connected OpenMausBot MCP server.",
        "TOOL_NOT_FOUND",
        404,
      );
    }

    const serializedArgs = JSON.stringify(input.args);
    if (serializedArgs.length > 50_000) {
      throw new OpenMausBotMcpError("Tool arguments exceed the 50 KB limit.", "INVALID_CONFIG", 400);
    }

    const confirmation = issueMcpConfirmation({
      actor: input.actor,
      tool: `openmausbot:${input.toolName}`,
      args: input.args,
    });

    return { tool, args: input.args, ...confirmation };
  }

  async executeToolCall(input: {
    actor: string;
    toolName: string;
    args: Record<string, unknown>;
    confirmationToken: string;
  }) {
    const confirmed = consumeMcpConfirmation({
      token: input.confirmationToken,
      actor: input.actor,
      tool: `openmausbot:${input.toolName}`,
      args: input.args,
    });

    if (!confirmed) {
      throw new OpenMausBotMcpError(
        "A valid, unexpired confirmation for this exact tool and arguments is required.",
        "CONFIRMATION_REQUIRED",
        403,
      );
    }

    const tool = (await this.listTools()).find((candidate) => candidate.name === input.toolName);
    if (!tool) {
      throw new OpenMausBotMcpError(
        "The requested tool is not exposed by the connected OpenMausBot MCP server.",
        "TOOL_NOT_FOUND",
        404,
      );
    }

    const client = await this.getClient();
    const result = await client.callTool({ name: input.toolName, arguments: input.args });
    if (result && typeof result === "object" && "isError" in result && result.isError === true) {
      throw new OpenMausBotMcpError(
        "OpenMausBot rejected the tool call. Pair the desktop session if authorization is required, then try again.",
        "TOOL_EXECUTION_FAILED",
        502,
      );
    }
    return result;
  }

  async close() {
    const client = this.client;
    this.client = undefined;
    if (client) await client.close();
  }
}

export const openMausBotMcpService = new OpenMausBotMcpService();
