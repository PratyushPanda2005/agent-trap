import { Router } from "express";
import * as eventsController from "../controllers/events.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { idParamSchema } from "../validators/agents.validator";
import {
  createEventBodySchema,
  listEventsQuerySchema,
} from "../validators/events.validator";

const eventsRouter = Router();

eventsRouter.get(
  "/",
  validateRequest({ query: listEventsQuerySchema }),
  eventsController.listEvents,
);
eventsRouter.get(
  "/threats",
  validateRequest({ query: listEventsQuerySchema }),
  eventsController.listThreats,
);
eventsRouter.get(
  "/:id",
  validateRequest({ params: idParamSchema }),
  eventsController.getEvent,
);
eventsRouter.post(
  "/",
  validateRequest({ body: createEventBodySchema }),
  eventsController.createEvent,
);

export default eventsRouter;

