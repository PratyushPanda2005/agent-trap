import { AppError } from "../middleware/error.middleware";
import * as approvalsRepo from "../repositories/approvals.repository";
import { buildPaginatedResult } from "../utils/pagination";

export async function listApprovals(filter: approvalsRepo.ApprovalListFilter) {
  const { items, total } = await approvalsRepo.findApprovals(filter);
  return buildPaginatedResult(items, filter.page, filter.limit, total);
}

export async function getApproval(id: string) {
  const approval = await approvalsRepo.findApprovalById(id);
  if (!approval) {
    throw new AppError("Approval request not found", 404, "NOT_FOUND");
  }
  return approval;
}

export async function decideApproval(input: {
  id: string;
  decision: "APPROVED" | "DENIED";
  reviewerNote: string;
  reviewedBy: string;
}) {
  const existing = await approvalsRepo.findApprovalById(input.id);
  if (!existing) {
    throw new AppError("Approval request not found", 404, "NOT_FOUND");
  }
  if (existing.status !== "PENDING") {
    throw new AppError(
      `Approval request is already ${existing.status.toLowerCase()}`,
      409,
      "APPROVAL_ALREADY_DECIDED",
    );
  }
  if (existing.expiresAt && existing.expiresAt.getTime() < Date.now()) {
    throw new AppError(
      "Approval request has expired",
      409,
      "APPROVAL_EXPIRED",
    );
  }

  return approvalsRepo.resolveApproval({
    id: existing.id,
    eventId: existing.eventId,
    agentId: existing.agentId,
    riskScore: existing.event.riskScore,
    status: input.decision,
    decision: input.decision,
    reviewerNote: input.reviewerNote,
    reviewedBy: input.reviewedBy,
  });
}

