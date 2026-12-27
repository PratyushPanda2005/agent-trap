import type { Prisma } from "@prisma/client";
import { AppError } from "../middleware/error.middleware";
import { recordAdminAction } from "../repositories/audit.repository";
import * as agentsRepo from "../repositories/agents.repository";
import { prisma } from "../config/database";
import { buildPaginatedResult } from "../utils/pagination";

export async function listAgents(filter: agentsRepo.AgentListFilter) {
  const { items, total } = await agentsRepo.findAgents(filter);
  return buildPaginatedResult(items, filter.page, filter.limit, total);
}

export async function getAgent(id: string) {
  const agent = await agentsRepo.findAgentById(id);
  if (!agent) {
    throw new AppError("Agent not found", 404, "NOT_FOUND");
  }
  return agent;
}

export async function createAgent(data: Parameters<typeof agentsRepo.createAgent>[0]) {
  return agentsRepo.createAgent(data);
}

export async function updateAgent(
  id: string,
  data: Parameters<typeof agentsRepo.updateAgent>[1],
) {
  const agent = await agentsRepo.updateAgent(id, data);
  await recordAdminAction(
    "AGENT_UPDATED",
    `Updated ${agent.name} (${Object.keys(data).join(", ")})`,
    { ...data } as Prisma.InputJsonObject,
    id,
  );
  return agent;
}

export async function deleteAgent(id: string) {
  return agentsRepo.deleteAgent(id);
}

export async function listAgentSessions(agentId: string) {
  await getAgent(agentId);
  return agentsRepo.findAgentSessions(agentId);
}

export async function createAgentSession(
  agentId: string,
  metadata?: Record<string, unknown>,
) {
  await getAgent(agentId);
  return agentsRepo.createAgentSession(
    agentId,
    metadata as Prisma.InputJsonValue | undefined,
  );
}

export async function closeAgentSession(agentId: string, sessionId: string) {
  const result = await agentsRepo.closeAgentSession(agentId, sessionId);
  if (result.count === 0) {
    throw new AppError(
      "Active agent session not found",
      404,
      "NOT_FOUND",
    );
  }
  return { id: sessionId, agentId, status: "CLOSED" as const };
}


/** Tool grants by agent ID or slug, for listing what an MCP client may see. */
export async function getToolPermissions(idOrSlug: string) {
  const agent = await prisma.agent.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { allowedTools: true, deniedTools: true },
  });
  if (!agent) throw new AppError("Agent not found", 404, "NOT_FOUND");
  return agent;
}
