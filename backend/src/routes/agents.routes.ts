import { Router } from "express";
import * as agentsController from "../controllers/agents.controller";
import { validateRequest } from "../middleware/validation.middleware";
import {
  createAgentBodySchema,
  idParamSchema,
  listAgentsQuerySchema,
  updateAgentBodySchema,
} from "../validators/agents.validator";

const agentsRouter = Router();

agentsRouter.get(
  "/",
  validateRequest({ query: listAgentsQuerySchema }),
  agentsController.listAgents,
);
agentsRouter.get(
  "/:id",
  validateRequest({ params: idParamSchema }),
  agentsController.getAgent,
);
agentsRouter.post(
  "/",
  validateRequest({ body: createAgentBodySchema }),
  agentsController.createAgent,
);
agentsRouter.patch(
  "/:id",
  validateRequest({ params: idParamSchema, body: updateAgentBodySchema }),
  agentsController.updateAgent,
);
agentsRouter.delete(
  "/:id",
  validateRequest({ params: idParamSchema }),
  agentsController.deleteAgent,
);

export default agentsRouter;

