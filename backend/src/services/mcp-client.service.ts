import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { existsSync } from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { AppError } from "../middleware/error.middleware";

const DEFAULT_MOCK_MCP_ENTRY = path.resolve(
  __dirname,
  "../../../mock-mcp-server/dist/index.js",
);

export function isDownstreamMcpAvailable(): boolean {
  return Boolean(env.MOCK_MCP_URL) || existsSync(DEFAULT_MOCK_MCP_ENTRY);
}

async function withDownstreamClient<T>(
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({
    name: "agenttrap-backend-client",
    version: "0.1.0",
  });

  const transport = env.MOCK_MCP_URL
    ? new StreamableHTTPClientTransport(new URL(env.MOCK_MCP_URL))
    : existsSync(DEFAULT_MOCK_MCP_ENTRY)
      ? new StdioClientTransport({
          command: process.execPath,
          args: [DEFAULT_MOCK_MCP_ENTRY],
        })
      : null;

  if (!transport) {
    throw new AppError(
      "Downstream mock MCP server is not configured or built",
      503,
      "MCP_SERVER_UNAVAILABLE",
    );
  }

  await client.connect(transport);
  try {
    return await run(client);
  } finally {
    await client.close();
  }
}

export async function listDownstreamTools() {
  return withDownstreamClient(async (client) => {
    const { tools } = await client.listTools();
    return tools;
  });
}

export async function callDownstreamTool(
  toolName: string,
  args: Record<string, unknown>,
) {
  const start = Date.now();
  return withDownstreamClient(async (client) => {
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        client.callTool({
          name: toolName,
          arguments: args,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(
              new AppError(
                `Downstream MCP tool "${toolName}" timed out after ${env.MCP_TOOL_TIMEOUT_MS}ms`,
                504,
                "MCP_TOOL_TIMEOUT",
              ),
            );
          }, env.MCP_TOOL_TIMEOUT_MS);
        }),
      ]);

      return {
        executed: !result.isError,
        mode: env.MOCK_MCP_URL ? "mcp-http" : "mcp-stdio",
        toolName,
        durationMs: Date.now() - start,
        isError: Boolean(result.isError),
        content: result.content,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        `Downstream MCP tool "${toolName}" execution failed`,
        502,
        "MCP_TOOL_EXECUTION_FAILED",
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
}

