import type { ApprovalStatus, PolicyDecision, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { AppError } from "../middleware/error.middleware";
import { getPaginationOffsets } from "../utils/pagination";

export interface ApprovalListFilter {
  page: number;
  limit: number;
  sortOrder: "asc" | "desc";
  status?: ApprovalStatus;
  agentId?: string;
}

/** Marks overdue pending requests expired so queues and counts stay truthful. */
export async function expireStaleApprovals() {
  await prisma.approval.updateMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
}

export async function findApprovals(filter: ApprovalListFilter) {
  const where: Prisma.ApprovalWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.agentId ? { agentId: filter.agentId } : {}),
  };
  const { skip, take } = getPaginationOffsets(filter.page, filter.limit);

  const [items, total] = await Promise.all([
    prisma.approval.findMany({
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
            summary: true,
            severity: true,
            riskScore: true,
            decision: true,
            reviewThreshold: true,
            occurredAt: true,
          },
        },
      },
    }),
    prisma.approval.count({ where }),
  ]);

  return { items, total };
}

export async function findApprovalById(id: string) {
  return prisma.approval.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, name: true, slug: true } },
      event: {
        include: {
          toolCall: { include: { threatAnalysis: true } },
        },
      },
    },
  });
}

export async function resolveApproval(input: {
  id: string;
  eventId: string;
  agentId: string;
  riskScore: number;
  status: "APPROVED" | "DENIED";
  decision: PolicyDecision;
  reviewerNote: string;
  reviewedBy: string;
}) {
  return prisma.$transaction(async (tx) => {
    const reviewedAt = new Date();

    const { count } = await tx.approval.updateMany({
      where: { id: input.id, status: "PENDING", expiresAt: { gte: reviewedAt } },
      data: {
        status: input.status,
        reviewerNote: input.reviewerNote,
        reviewedBy: input.reviewedBy,
        reviewedAt,
      },
    });
    if (count === 0) {
      throw new AppError(
        "Approval request was already decided or has expired",
        409,
        "APPROVAL_ALREADY_DECIDED",
      );
    }
    if (input.status === "DENIED") {
      await tx.toolCall.updateMany({
        where: { event: { id: input.eventId } },
        data: { status: "BLOCKED" },
      });
    }

    const approval = await tx.approval.findUniqueOrThrow({
      where: { id: input.id },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
        event: true,
      },
    });

    await tx.securityEvent.update({
      where: { id: input.eventId },
      data: {
        decision: input.decision,
        reviewerNote: input.reviewerNote,
      },
    });

    await tx.auditLog.create({
      data: {
        eventId: input.eventId,
        agentId: input.agentId,
        action: `APPROVAL_${input.status}`,
        actor: input.reviewedBy,
        decision: input.decision,
        reason: input.reviewerNote || `Approval ${input.status.toLowerCase()}`,
        policyCategory: "human_approval",
        matchedRule: `approval.${input.status.toLowerCase()}`,
        riskScore: input.riskScore,
        details: {
          approvalId: input.id,
          reviewerNote: input.reviewerNote,
        },
      },
    });

    return approval;
  });
}

