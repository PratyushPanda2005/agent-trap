import { Router } from "express";
import * as eventsController from "../controllers/events.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { listToolCallsQuerySchema } from "../validators/events.validator";

const toolCallsRouter = Router();

toolCallsRouter.get(
  "/",
  validateRequest({ query: listToolCallsQuerySchema }),
  eventsController.listToolCalls,
);

export default toolCallsRouter;

