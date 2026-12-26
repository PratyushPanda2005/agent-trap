import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { env } from "../config/env";
import { createGatewayMcpServer } from "./gateway-mcp-server";

async function main() {
  const server = await createGatewayMcpServer({
    agentId: process.env.AGENT_ID ?? env.DEFAULT_AGENT_SLUG,
    sessionId: process.env.SESSION_ID,
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("AgentTrap MCP Gateway listening on stdio");
}

main().catch((error) => {
  console.error("Failed to start AgentTrap MCP Gateway:", error);
  process.exit(1);
});

