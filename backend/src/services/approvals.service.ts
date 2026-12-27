import { AppError } from "../middleware/error.middleware";
import * as approvalsRepo from "../repositories/approvals.repository";
import { buildPaginatedResult } from "../utils/pagination";
import { redact } from "../utils/redact";

export async function listApprovals(filter: approvalsRepo.ApprovalListFilter) {
  await approvalsRepo.expireStaleApprovals();
  const { items, total } = await approvalsRepo.findApprovals(filter);
  return buildPaginatedResult(redact(items), filter.page, filter.limit, total);
}

export async function getApproval(id: string) {
  const approval = await approvalsRepo.findApprovalById(id);
  if (!approval) {
    throw new AppError("Approval request not found", 404, "NOT_FOUND");
  }
  return redact(approval);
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

  const approval = await approvalsRepo.resolveApproval({
    id: existing.id,
    eventId: existing.eventId,
    agentId: existing.agentId,
    riskScore: existing.event.riskScore,
    status: input.decision,
    decision: input.decision,
    reviewerNote: input.reviewerNote,
    reviewedBy: input.reviewedBy,
  });
  return redact(approval);
}

