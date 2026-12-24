import { Router } from "express";
import * as approvalsController from "../controllers/approvals.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { idParamSchema } from "../validators/agents.validator";
import {
  decideApprovalBodySchema,
  listApprovalsQuerySchema,
} from "../validators/approvals.validator";

const approvalsRouter = Router();

approvalsRouter.get(
  "/",
  validateRequest({ query: listApprovalsQuerySchema }),
  approvalsController.listApprovals,
);
approvalsRouter.get(
  "/:id",
  validateRequest({ params: idParamSchema }),
  approvalsController.getApproval,
);
approvalsRouter.post(
  "/:id/decision",
  validateRequest({ params: idParamSchema, body: decideApprovalBodySchema }),
  approvalsController.decideApproval,
);

export default approvalsRouter;

