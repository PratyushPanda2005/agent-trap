import { Router } from "express";
import * as analyticsController from "../controllers/analytics.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { dashboardAnalyticsQuerySchema } from "../validators/analytics.validator";

const analyticsRouter = Router();

analyticsRouter.get(
  "/dashboard",
  validateRequest({ query: dashboardAnalyticsQuerySchema }),
  analyticsController.getDashboardAnalytics,
);

export default analyticsRouter;

