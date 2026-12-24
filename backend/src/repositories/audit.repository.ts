import type { PolicyDecision, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { getPaginationOffsets } from "../utils/pagination";

export interface AuditLogFilter {
  page: number;
  limit: number;
  sortOrder: "asc" | "desc";
  agentId?: string;
  eventId?: string;
  decision?: PolicyDecision;
  action?: string;
  search?: string;
}

export async function findAuditLogs(filter: AuditLogFilter) {
  const where: Prisma.AuditLogWhereInput = {
    ...(filter.agentId ? { agentId: filter.agentId } : {}),
    ...(filter.eventId ? { eventId: filter.eventId } : {}),
    ...(filter.decision ? { decision: filter.decision } : {}),
    ...(filter.action
      ? { action: { contains: filter.action, mode: "insensitive" } }
      : {}),
    ...(filter.search
      ? {
          OR: [
            { action: { contains: filter.search, mode: "insensitive" } },
            { actor: { contains: filter.search, mode: "insensitive" } },
            { agent: { name: { contains: filter.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const { skip, take } = getPaginationOffsets(filter.page, filter.limit);

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: filter.sortOrder },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
        event: {
          select: {
            id: true,
            eventNumber: true,
            eventType: true,
            toolName: true,
            severity: true,
            riskScore: true,
            decision: true,
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, total };
}

