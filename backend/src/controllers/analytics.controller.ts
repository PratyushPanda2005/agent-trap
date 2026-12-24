import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import * as analyticsService from "../services/analytics.service";
import { sendSuccess } from "../utils/api-response";
import type { dashboardAnalyticsQuerySchema } from "../validators/analytics.validator";

export async function getDashboardAnalytics(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<
      typeof dashboardAnalyticsQuerySchema
    >;
    const analytics = await analyticsService.getDashboardAnalytics(query.hours);
    sendSuccess(res, "Dashboard analytics retrieved", analytics);
  } catch (error) {
    next(error);
  }
}

