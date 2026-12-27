import type { NextFunction, Request, Response } from "express";
import {
  getDatabaseHealth,
  getIntegrationHealth,
  getServiceHealth,
} from "../services/health.service";
import { sendSuccess } from "../utils/api-response";

export function getHealth(_req: Request, res: Response): void {
  const health = getServiceHealth();
  sendSuccess(res, "AgentTrap backend is running", health, 200);
}

export async function getDbHealth(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const dbHealth = await getDatabaseHealth();
    const isHealthy = dbHealth.status === "healthy";
    sendSuccess(
      res,
      isHealthy ? "Database is connected" : "Database is unavailable",
      dbHealth,
      isHealthy ? 200 : 503,
    );
  } catch (error) {
    next(error);
  }
}


export async function getIntegrations(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendSuccess(res, "Integration status", await getIntegrationHealth());
  } catch (error) {
    next(error);
  }
}
