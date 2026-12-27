import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import * as approvalsService from "../services/approvals.service";
import { currentActor } from "../utils/actor";
import { sendPaginated, sendSuccess } from "../utils/api-response";
import type { listApprovalsQuerySchema } from "../validators/approvals.validator";

export async function listApprovals(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<
      typeof listApprovalsQuerySchema
    >;
    const result = await approvalsService.listApprovals(query);
    sendPaginated(res, "Approvals retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getApproval(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const approval = await approvalsService.getApproval(String(req.params.id));
    sendSuccess(res, "Approval retrieved", approval);
  } catch (error) {
    next(error);
  }
}

export async function decideApproval(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const approval = await approvalsService.decideApproval({
      id: String(req.params.id),
      decision: req.body.decision,
      reviewerNote: req.body.reviewerNote,
      // A verified sign-in outranks any name in the request.
      reviewedBy: currentActor() ?? req.body.reviewedBy,
    });
    sendSuccess(res, `Approval ${approval.status.toLowerCase()}`, approval);
  } catch (error) {
    next(error);
  }
}

