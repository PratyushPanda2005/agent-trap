import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SentEmailReceipt } from "./data/fixtures.js";
import { registerMockTools } from "./tools/register-tools.js";

export function createMockMcpServer(sentOutbox: SentEmailReceipt[] = []) {
  const server = new McpServer({
    name: "agenttrap-mock-mcp-server",
    version: "0.1.0",
  });

  registerMockTools(server, sentOutbox);

  return server;
}

