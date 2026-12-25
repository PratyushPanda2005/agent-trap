import type { AgentStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { getPaginationOffsets } from "../utils/pagination";

export interface AgentListFilter {
  page: number;
  limit: number;
  status?: AgentStatus;
  search?: string;
}

export async function findAgents(filter: AgentListFilter) {
  const where: Prisma.AgentWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.search
      ? {
          OR: [
            { name: { contains: filter.search, mode: "insensitive" } },
            { slug: { contains: filter.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const { skip, take } = getPaginationOffsets(filter.page, filter.limit);

  const [items, total] = await Promise.all([
    prisma.agent.findMany({
      where,
      skip,
      take,
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { events: true, toolCalls: true, approvals: true },
        },
        events: {
          take: 6,
          orderBy: { occurredAt: "desc" },
          select: {
            id: true,
            eventNumber: true,
            eventType: true,
            toolName: true,
            severity: true,
            riskScore: true,
            decision: true,
            occurredAt: true,
          },
        },
      },
    }),
    prisma.agent.count({ where }),
  ]);

  return { items, total };
}

export async function findAgentById(id: string) {
  return prisma.agent.findUnique({
    where: { id },
    include: {
      sessions: {
        take: 10,
        orderBy: { startedAt: "desc" },
      },
      events: {
        take: 10,
        orderBy: { occurredAt: "desc" },
      },
      _count: {
        select: { events: true, toolCalls: true, approvals: true },
      },
    },
  });
}

export async function createAgent(data: Prisma.AgentCreateInput) {
  return prisma.agent.create({ data });
}

export async function updateAgent(id: string, data: Prisma.AgentUpdateInput) {
  return prisma.agent.update({ where: { id }, data });
}

export async function deleteAgent(id: string) {
  return prisma.agent.delete({ where: { id } });
}

export async function findAgentSessions(agentId: string) {
  return prisma.agentSession.findMany({
    where: { agentId },
    orderBy: { startedAt: "desc" },
    take: 50,
  });
}

export async function createAgentSession(
  agentId: string,
  metadata?: Prisma.InputJsonValue,
) {
  return prisma.agentSession.create({
    data: {
      agentId,
      status: "ACTIVE",
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });
}

export async function closeAgentSession(agentId: string, sessionId: string) {
  return prisma.agentSession.updateMany({
    where: { id: sessionId, agentId, status: "ACTIVE" },
    data: { status: "CLOSED", endedAt: new Date() },
  });
}

