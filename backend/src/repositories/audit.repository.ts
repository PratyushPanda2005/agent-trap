import type { PolicyDecision, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { eventNumberFrom } from "./events.repository";
import { currentActor } from "../utils/actor";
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

export async function recordAdminAction(
  action: string,
  reason: string,
  details: Prisma.InputJsonValue,
  agentId?: string,
) {
  const data: Prisma.AuditLogUncheckedCreateInput = {
    action,
    actor: currentActor() ?? "console-admin",
    reason,
    details,
    ...(agentId !== undefined ? { agentId } : {}),
  };
  await prisma.auditLog.create({ data });
}

export async function findAuditLogs(filter: AuditLogFilter) {
  const number = filter.search ? eventNumberFrom(filter.search) : undefined;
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
            { reason: { contains: filter.search, mode: "insensitive" } },
            { actor: { contains: filter.search, mode: "insensitive" } },
            { agent: { name: { contains: filter.search, mode: "insensitive" } } },
            ...(number !== undefined ? [{ event: { eventNumber: number } }] : []),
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

