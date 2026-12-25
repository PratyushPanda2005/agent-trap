import { Router } from "express";
import * as policiesController from "../controllers/policies.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { idParamSchema } from "../validators/agents.validator";
import {
  createPolicyBodySchema,
  listPoliciesQuerySchema,
  updatePolicyBodySchema,
} from "../validators/policies.validator";

const policiesRouter = Router();

policiesRouter.get(
  "/",
  validateRequest({ query: listPoliciesQuerySchema }),
  policiesController.listPolicies,
);
policiesRouter.get(
  "/:id",
  validateRequest({ params: idParamSchema }),
  policiesController.getPolicy,
);
policiesRouter.post(
  "/",
  validateRequest({ body: createPolicyBodySchema }),
  policiesController.createPolicy,
);
policiesRouter.patch(
  "/:id",
  validateRequest({ params: idParamSchema, body: updatePolicyBodySchema }),
  policiesController.updatePolicy,
);
policiesRouter.delete(
  "/:id",
  validateRequest({ params: idParamSchema }),
  policiesController.deletePolicy,
);

export default policiesRouter;

