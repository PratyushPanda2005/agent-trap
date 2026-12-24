import { Router } from "express";
import * as gatewayController from "../controllers/gateway.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { idParamSchema } from "../validators/agents.validator";
import {
  executeApprovedBodySchema,
  interceptToolCallBodySchema,
} from "../validators/gateway.validator";

const gatewayRouter = Router();

gatewayRouter.post(
  "/intercept",
  validateRequest({ body: interceptToolCallBodySchema }),
  gatewayController.interceptToolCall,
);

gatewayRouter.post(
  "/approvals/:id/execute",
  validateRequest({ params: idParamSchema, body: executeApprovedBodySchema }),
  gatewayController.executeApproved,
);

export default gatewayRouter;

