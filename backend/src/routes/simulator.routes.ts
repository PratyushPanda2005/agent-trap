import { Router } from "express";
import { z } from "zod";
import { validateRequest } from "../middleware/validation.middleware";
import * as simulator from "../services/simulator.service";
import { sendSuccess } from "../utils/api-response";

const simulatorRouter = Router();

simulatorRouter.get("/scenarios", (_req, res) => {
  sendSuccess(res, "Scenarios retrieved", simulator.listScenarios());
});

simulatorRouter.post(
  "/run",
  validateRequest({ body: z.object({ scenarioId: z.string().min(1).max(100) }) }),
  async (req, res, next) => {
    try {
      sendSuccess(res, "Scenario completed", await simulator.runScenario(req.body.scenarioId));
    } catch (error) {
      next(error);
    }
  },
);

simulatorRouter.post("/run-all", async (_req, res, next) => {
  try {
    sendSuccess(res, "Scenarios completed", await simulator.runAllScenarios());
  } catch (error) {
    next(error);
  }
});

export default simulatorRouter;
