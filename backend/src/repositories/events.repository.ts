import type {
  PolicyDecision,
  Prisma,
  Severity,
  ToolCallStatus,
} from "@prisma/client";
import { prisma } from "../config/database";
import { getPaginationOffsets } from "../utils/pagination";
import { computeRequestHash } from "../utils/request-hash";

export interface EventListFilter {
  page: number;
  limit: number;
  sortOrder: "asc" | "desc";
  agentId?: string;
  severity?: Severity;
  decision?: PolicyDecision;
  toolName?: string;
  minRisk?: number;
  search?: string;
  hours?: number;
}

export interface ToolCallListFilter {
  page: number;
  limit: number;
  sortOrder: "asc" | "desc";
  agentId?: string;
  toolName?: string;
  status?: ToolCallStatus;
}

/** Accepts "1250" or "#1250" as an event number. */
export function eventNumberFrom(search: string): number | undefined {
  const match = /^#?(\d{1,9})$/.exec(search);
  return match ? Number(match[1]) : undefined;
}

function buildEventWhere(filter: EventListFilter): Prisma.SecurityEventWhereInput {
  const since = filter.hours
    ? new Date(Date.now() - filter.hours * 3600000)
    : undefined;
  const number = filter.search ? eventNumberFrom(filter.search) : undefined;

  return {
    ...(filter.agentId ? { agentId: filter.agentId } : {}),
    ...(filter.severity ? { severity: filter.severity } : {}),
    ...(filter.decision ? { decision: filter.decision } : {}),
    ...(filter.toolName ? { toolName: filter.toolName } : {}),
    ...(filter.minRisk !== undefined ? { riskScore: { gte: filter.minRisk } } : {}),
    ...(since ? { occurredAt: { gte: since } } : {}),
    ...(filter.search
      ? {
          OR: [
            { eventType: { contains: filter.search, mode: "insensitive" } },
            { toolName: { contains: filter.search, mode: "insensitive" } },
            { summary: { contains: filter.search, mode: "insensitive" } },
            { agent: { name: { contains: filter.search, mode: "insensitive" } } },
            ...(number !== undefined ? [{ eventNumber: number }] : []),
          ],
        }
      : {}),
  };
}

export async function findEvents(filter: EventListFilter) {
  const where = buildEventWhere(filter);
  const { skip, take } = getPaginationOffsets(filter.page, filter.limit);

  const [items, total] = await Promise.all([
    prisma.securityEvent.findMany({
      where,
      skip,
      take,
      orderBy: { occurredAt: filter.sortOrder },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
        approval: {
          select: {
            id: true,
            status: true,
            reviewerNote: true,
            reviewedBy: true,
            reviewedAt: true,
            expiresAt: true,
            usedAt: true,
          },
        },
        toolCall: {
          select: {
            id: true,
            requestId: true,
            status: true,
            threatAnalysis: true,
          },
        },
      },
    }),
    prisma.securityEvent.count({ where }),
  ]);

  return { items, total };
}

export async function findEventById(id: string) {
  return prisma.securityEvent.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, name: true, slug: true, environment: true } },
      policy: {
        select: {
          id: true,
          name: true,
          reviewThreshold: true,
          blockThreshold: true,
        },
      },
      toolCall: {
        include: { threatAnalysis: true },
      },
      approval: true,
      auditLogs: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function createEventWithRelations(input: {
  agentId: string;
  sessionId?: string;
  policyId?: string;
  eventType: string;
  toolName: string;
  summary: string;
  severity: Severity;
  riskScore: number;
  decision: PolicyDecision;
  reviewThreshold: number;
  isMalicious: boolean;
  threatType: string;
  arguments?: Prisma.InputJsonValue;
  resource?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const toolCallStatus: ToolCallStatus =
      input.decision === "BLOCKED"
        ? "BLOCKED"
        : input.decision === "REVIEW"
          ? "PENDING"
          : "EXECUTED";

    const requestHash = computeRequestHash({
      agentId: input.agentId,
      toolName: input.toolName,
      arguments:
        (input.arguments as Record<string, unknown> | undefined) ?? {},
      resource: input.resource ?? null,
    });

    const toolCall = await tx.toolCall.create({
      data: {
        agentId: input.agentId,
        sessionId: input.sessionId,
        toolName: input.toolName,
        arguments: input.arguments ?? {},
        resource: input.resource,
        requestHash,
        status: toolCallStatus,
        threatAnalysis: {
          create: {
            isMalicious: input.isMalicious,
            threatType: input.threatType,
            riskScore: input.riskScore,
            severity: input.severity,
            explanation: input.summary,
            source: "api",
          },
        },
      },
    });

    const event = await tx.securityEvent.create({
      data: {
        agentId: input.agentId,
        sessionId: input.sessionId,
        toolCallId: toolCall.id,
        policyId: input.policyId,
        eventType: input.eventType,
        toolName: input.toolName,
        summary: input.summary,
        severity: input.severity,
        riskScore: input.riskScore,
        decision: input.decision,
        reviewThreshold: input.reviewThreshold,
      },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
        toolCall: { include: { threatAnalysis: true } },
      },
    });

    if (input.decision === "REVIEW") {
      await tx.approval.create({
        data: {
          eventId: event.id,
          agentId: input.agentId,
          toolName: input.toolName,
          toolArguments: input.arguments ?? {},
          resource: input.resource,
          requestHash,
          policyId: input.policyId,
          policyCategory: "risk_threshold",
          matchedRule: "risk.reviewThreshold",
          reason: input.summary,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });
    }

    await tx.auditLog.create({
      data: {
        eventId: event.id,
        agentId: input.agentId,
        action: `TOOL_CALL_${input.decision}`,
        actor: "policy-engine",
        decision: input.decision,
        reason: input.summary,
        policyId: input.policyId,
        policyCategory: "risk_threshold",
        matchedRule:
          input.decision === "BLOCKED"
            ? "risk.blockThreshold"
            : input.decision === "REVIEW"
              ? "risk.reviewThreshold"
              : "risk.allow",
        riskScore: input.riskScore,
        details: {
          requestHash,
          toolName: input.toolName,
          eventType: input.eventType,
          severity: input.severity,
        },
      },
    });

    await tx.agent.update({
      where: { id: input.agentId },
      data: { lastSeenAt: event.occurredAt },
    });

    return event;
  });
}

export async function findToolCalls(filter: ToolCallListFilter) {
  const where: Prisma.ToolCallWhereInput = {
    ...(filter.agentId ? { agentId: filter.agentId } : {}),
    ...(filter.toolName ? { toolName: filter.toolName } : {}),
    ...(filter.status ? { status: filter.status } : {}),
  };
  const { skip, take } = getPaginationOffsets(filter.page, filter.limit);

  const [items, total] = await Promise.all([
    prisma.toolCall.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: filter.sortOrder },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
        threatAnalysis: true,
        event: {
          select: {
            id: true,
            eventNumber: true,
            decision: true,
            severity: true,
            riskScore: true,
          },
        },
      },
    }),
    prisma.toolCall.count({ where }),
  ]);

  return { items, total };
}

