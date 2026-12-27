import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { env } from "../config/env";
import { getToolPermissions } from "../services/agents.service";
import { createGatewayMcpServer } from "./gateway-mcp-server";

async function main() {
  const agentId = process.env.AGENT_ID ?? env.DEFAULT_AGENT_SLUG;
  const server = await createGatewayMcpServer({
    agentId,
    ...(await getToolPermissions(agentId)),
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

