import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import type { SentEmailReceipt } from "./data/fixtures.js";
import { createMockMcpServer } from "./server.js";

const useHttp =
  process.argv.includes("--http") || process.env.MCP_TRANSPORT === "http";

const sharedOutbox: SentEmailReceipt[] = [];

async function startStdio() {
  const server = createMockMcpServer(sharedOutbox);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("AgentTrap Mock MCP Server running on stdio");
}

async function startHttp() {
  const port = Number(process.env.PORT ?? 5002);
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({
      success: true,
      service: "agenttrap-mock-mcp-server",
      transport: "streamable-http",
      tools: [
        "read_email",
        "read_file",
        "send_email",
        "list_files",
        "search_documents",
        "fetch_url",
        "submit_payment",
      ],
    });
  });

  app.post("/mcp", async (req, res) => {
    const server = createMockMcpServer(sharedOutbox);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("MCP HTTP request error:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  app.listen(port, () => {
    console.log(
      `AgentTrap Mock MCP Server listening on http://localhost:${port} (POST /mcp, GET /health)`,
    );
  });
}

if (useHttp) {
  void startHttp();
} else {
  void startStdio();
}

