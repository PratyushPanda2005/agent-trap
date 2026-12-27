import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, type ZodTypeAny } from "zod";
import { env } from "../config/env";
import * as gatewayService from "../services/gateway.service";
import { listDownstreamTools } from "../services/mcp-client.service";
import { findTool } from "../services/tool-registry";

export interface InterceptGatewayInput {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
}

export interface InterceptGatewayResult {
  decision: "ALLOW" | "BLOCK" | "APPROVAL_REQUIRED";
  reason: string;
  requestHash: string;
  executed: boolean;
  /** Tool content that passed inspection, or null when nothing may be returned. */
  output: unknown;
  event: {
    id: string;
    approval?: { id: string; expiresAt: Date | string } | null;
  };
}

export interface GatewayMcpOptions {
  agentId?: string;
  sessionId?: string;
  allowedTools?: string[];
  deniedTools?: string[];
  intercept?: (input: InterceptGatewayInput) => Promise<InterceptGatewayResult>;
}

function jsonSchemaPropertyToZod(prop: Record<string, unknown>): ZodTypeAny {
  const type = prop.type;
  let schema: ZodTypeAny;

  if (type === "number" || type === "integer") {
    schema = type === "integer" ? z.number().int() : z.number();
  } else if (type === "boolean") {
    schema = z.boolean();
  } else if (type === "array") {
    schema = z.array(z.unknown());
  } else if (type === "object") {
    schema = z.record(z.unknown());
  } else {
    schema = z.string();
  }

  if (typeof prop.description === "string") {
    schema = schema.describe(prop.description);
  }
  return schema;
}

function buildZodShapeFromJsonSchema(
  inputSchema?: Record<string, unknown>,
): Record<string, ZodTypeAny> {
  const properties =
    (inputSchema?.properties as Record<string, Record<string, unknown>>) ?? {};
  const required = new Set(
    Array.isArray(inputSchema?.required)
      ? (inputSchema.required as string[])
      : [],
  );

  const shape: Record<string, ZodTypeAny> = {};
  for (const [key, prop] of Object.entries(properties)) {
    const base = jsonSchemaPropertyToZod(prop);
    shape[key] = required.has(key) ? base : base.optional();
  }
  return shape;
}

/** Names may be policy names or MCP names. An empty allowlist grants nothing. */
function isToolPermitted(
  mcpName: string,
  allowedTools?: string[],
  deniedTools: string[] = [],
): boolean {
  const tool = findTool(mcpName);
  if (!tool) return false;
  const listed = (names: string[]) =>
    names.includes(tool.name) || names.includes(tool.downstream);
  return !listed(deniedTools) && (allowedTools === undefined || listed(allowedTools));
}

const reply = (isError: boolean, body: Record<string, unknown>) => ({
  isError,
  content: [{ type: "text" as const, text: JSON.stringify(body, null, 2) }],
});

export async function createGatewayMcpServer(
  options: GatewayMcpOptions = {},
): Promise<McpServer> {
  const server = new McpServer({
    name: "agenttrap-mcp-gateway",
    version: "0.1.0",
  });

  const agentId = options.agentId ?? env.DEFAULT_AGENT_SLUG;
  const intercept: NonNullable<GatewayMcpOptions["intercept"]> =
    options.intercept ?? gatewayService.handleAgentCall;

  const downstreamTools = await listDownstreamTools();
  const permittedTools = downstreamTools.filter((tool) =>
    isToolPermitted(tool.name, options.allowedTools, options.deniedTools),
  );

  for (const tool of permittedTools) {
    const zodShape = buildZodShapeFromJsonSchema(
      tool.inputSchema as Record<string, unknown> | undefined,
    );

    const registerTool = server.registerTool.bind(server) as (
      name: string,
      config: {
        title?: string;
        description?: string;
        inputSchema?: Record<string, ZodTypeAny>;
      },
      cb: (args: Record<string, unknown>) => Promise<{
        isError?: boolean;
        content: Array<{ type: "text"; text: string }>;
      }>,
    ) => unknown;

    registerTool(
      tool.name,
      {
        title: tool.title ?? tool.name,
        description: tool.description ?? `Gateway-protected tool: ${tool.name}`,
        inputSchema: zodShape,
      },
      async (args: Record<string, unknown>) => {
        const result = await intercept({
          agentId,
          sessionId: options.sessionId,
          toolName: tool.name,
          arguments: args,
        });

        const reference = { requestHash: result.requestHash, eventId: result.event.id };
        if (result.decision === "BLOCK") {
          return reply(true, {
            decision: "BLOCK",
            blocked: true,
            reason: result.reason,
            ...reference,
          });
        }
        if (result.decision === "APPROVAL_REQUIRED") {
          return reply(true, {
            decision: "APPROVAL_REQUIRED",
            approvalRequired: true,
            reason: result.reason,
            approvalId: result.event.approval?.id,
            expiresAt: result.event.approval?.expiresAt,
            nextStep:
              "Wait for a person to approve this, then repeat the call with identical arguments.",
            ...reference,
          });
        }
        if (Array.isArray(result.output)) {
          return {
            isError: !result.executed,
            content: result.output as Array<{ type: "text"; text: string }>,
          };
        }
        return reply(!result.executed, { decision: "ALLOW", ...reference });
      },
    );
  }

  return server;
}

