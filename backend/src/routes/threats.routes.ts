import { Router } from "express";
import * as eventsController from "../controllers/events.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { listEventsQuerySchema } from "../validators/events.validator";

const threatsRouter = Router();

threatsRouter.get(
  "/",
  validateRequest({ query: listEventsQuerySchema }),
  eventsController.listThreats,
);

export default threatsRouter;

