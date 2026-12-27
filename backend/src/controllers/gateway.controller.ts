import type { NextFunction, Request, Response } from "express";
import * as gatewayService from "../services/gateway.service";
import * as mcpClientService from "../services/mcp-client.service";
import { sendSuccess } from "../utils/api-response";

export async function listDownstreamTools(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tools = await mcpClientService.listDownstreamTools();
    sendSuccess(res, "Downstream MCP tools discovered", tools);
  } catch (error) {
    next(error);
  }
}

export async function interceptToolCall(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await gatewayService.interceptToolCall(req.body);
    const statusCode =
      result.decision === "BLOCK"
        ? 403
        : result.decision === "APPROVAL_REQUIRED"
          ? 202
          : 200;
    sendSuccess(
      res,
      `Tool call ${result.decision.toLowerCase()}`,
      result,
      statusCode,
    );
  } catch (error) {
    next(error);
  }
}

export async function executeApproved(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await gatewayService.executeApprovedToolCall({
      approvalId: String(req.params.id),
      request: req.body.agentId ? req.body : undefined,
    });
    sendSuccess(res, "Approved tool call executed", result);
  } catch (error) {
    next(error);
  }
}

