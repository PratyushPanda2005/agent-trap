import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import { createGatewayMcpServer } from "../mcp/gateway-mcp-server";
import { agentAuthMiddleware } from "../middleware/auth.middleware";
import { getToolPermissions } from "../services/agents.service";

const mcpRouter = Router();

mcpRouter.post("/", agentAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const agentId = res.locals.agentId as string;
    const sessionIdHeader = req.header("x-session-id");

    const server = await createGatewayMcpServer({
      agentId,
      ...(await getToolPermissions(agentId)),
      sessionId: sessionIdHeader || undefined,
    });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    next(error);
  }
});

export default mcpRouter;

