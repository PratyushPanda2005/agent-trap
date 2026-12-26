import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import { createGatewayMcpServer } from "../mcp/gateway-mcp-server";

const mcpRouter = Router();

mcpRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const agentIdHeader = req.header("x-agent-id");
    const sessionIdHeader = req.header("x-session-id");

    const server = await createGatewayMcpServer({
      agentId: agentIdHeader || undefined,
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

