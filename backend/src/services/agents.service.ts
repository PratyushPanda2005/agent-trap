import { AppError } from "../middleware/error.middleware";
import * as agentsRepo from "../repositories/agents.repository";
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
  return agentsRepo.updateAgent(id, data);
}

export async function deleteAgent(id: string) {
  return agentsRepo.deleteAgent(id);
}

