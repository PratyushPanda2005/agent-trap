import { z } from "zod";
import { paginationQuerySchema } from "../utils/pagination";

export const approvalStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "DENIED",
  "EXPIRED",
]);

export const listApprovalsQuerySchema = paginationQuerySchema.extend({
  status: approvalStatusSchema.optional(),
  agentId: z.string().min(1).optional(),
});

export const decideApprovalBodySchema = z.object({
  decision: z.enum(["APPROVED", "DENIED"]),
  reviewerNote: z.string().trim().max(300).default(""),
  reviewedBy: z.string().trim().min(1).max(100).default("console-reviewer"),
});

