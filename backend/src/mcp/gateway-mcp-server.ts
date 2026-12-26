import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, type ZodTypeAny } from "zod";
import { env } from "../config/env";
import * as gatewayService from "../services/gateway.service";
import { listDownstreamTools } from "../services/mcp-client.service";

export interface InterceptGatewayInput {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
  resource?: string;
}

export interface InterceptGatewayResult {
  decision: "ALLOW" | "BLOCK" | "APPROVAL_REQUIRED";
  requiresApproval: boolean;
  reason: string;
  requestHash: string;
  toolCall: {
    id?: string;
    requestId?: string;
    executionResult?: unknown;
  };
  event: {
    id?: string;
  };
  approval: {
    id?: string;
    expiresAt?: Date | string;
  } | null;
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

function extractResourceHint(args: Record<string, unknown>): string | undefined {
  for (const key of ["path", "emailId", "to", "directory", "resource", "query"]) {
    const val = args[key];
    if (typeof val === "string" && val.length > 0) {
      return val;
    }
  }
  return undefined;
}

function isToolPermitted(
  toolName: string,
  allowedTools?: string[],
  deniedTools?: string[],
): boolean {
  if (deniedTools?.includes(toolName)) return false;
  if (allowedTools && allowedTools.length > 0) {
    return allowedTools.includes(toolName);
  }
  return true;
}

export async function createGatewayMcpServer(
  options: GatewayMcpOptions = {},
): Promise<McpServer> {
  const server = new McpServer({
    name: "agenttrap-mcp-gateway",
    version: "0.1.0",
  });

  const agentId = options.agentId ?? env.DEFAULT_AGENT_SLUG;
  const intercept =
    options.intercept ??
    (gatewayService.interceptToolCall as (
      input: InterceptGatewayInput,
    ) => Promise<InterceptGatewayResult>);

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
          resource: extractResourceHint(args),
        });

        if (result.decision === "BLOCK") {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    decision: "BLOCK",
                    blocked: true,
                    reason: result.reason,
                    requestId: result.toolCall.requestId,
                    requestHash: result.requestHash,
                    eventId: result.event.id,
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        if (result.decision === "APPROVAL_REQUIRED") {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    decision: "APPROVAL_REQUIRED",
                    approvalRequired: true,
                    reason: result.reason,
                    approvalId: result.approval?.id,
                    expiresAt: result.approval?.expiresAt,
                    requestId: result.toolCall.requestId,
                    requestHash: result.requestHash,
                    eventId: result.event.id,
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        const execResult = result.toolCall.executionResult as
          | { content?: Array<{ type: "text"; text: string }> }
          | undefined;

        if (execResult?.content && Array.isArray(execResult.content)) {
          return { content: execResult.content };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(
                {
                  decision: "ALLOW",
                  requestId: result.toolCall.requestId,
                  result: execResult ?? { executed: true },
                },
                null,
                2,
              ),
            },
          ],
        };
      },
    );
  }

  return server;
}

