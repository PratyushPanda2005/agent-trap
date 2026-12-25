import type { NextFunction, Request, Response } from "express";
import * as agentsService from "../services/agents.service";
import { sendPaginated, sendSuccess } from "../utils/api-response";
import type { listAgentsQuerySchema } from "../validators/agents.validator";
import type { z } from "zod";

export async function listAgents(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<typeof listAgentsQuerySchema>;
    const result = await agentsService.listAgents(query);
    sendPaginated(res, "Agents retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getAgent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agent = await agentsService.getAgent(String(req.params.id));
    sendSuccess(res, "Agent retrieved", agent);
  } catch (error) {
    next(error);
  }
}

export async function createAgent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agent = await agentsService.createAgent(req.body);
    sendSuccess(res, "Agent created", agent, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateAgent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agent = await agentsService.updateAgent(
      String(req.params.id),
      req.body,
    );
    sendSuccess(res, "Agent updated", agent);
  } catch (error) {
    next(error);
  }
}

export async function deleteAgent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await agentsService.deleteAgent(String(req.params.id));
    sendSuccess(res, "Agent deleted");
  } catch (error) {
    next(error);
  }
}

export async function listAgentSessions(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessions = await agentsService.listAgentSessions(
      String(req.params.id),
    );
    sendSuccess(res, "Agent sessions retrieved", sessions);
  } catch (error) {
    next(error);
  }
}

export async function createAgentSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await agentsService.createAgentSession(
      String(req.params.id),
      req.body?.metadata,
    );
    sendSuccess(res, "Agent session created", session, 201);
  } catch (error) {
    next(error);
  }
}

export async function closeAgentSession(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await agentsService.closeAgentSession(
      String(req.params.id),
      String(req.params.sessionId),
    );
    sendSuccess(res, "Agent session closed", result);
  } catch (error) {
    next(error);
  }
}

