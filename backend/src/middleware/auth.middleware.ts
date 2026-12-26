import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { sendError } from "../utils/api-response";

function extractToken(req: Request): string | undefined {
  const headerKey = req.header("x-api-key");
  if (headerKey) return headerKey.trim();

  const authHeader = req.header("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function apiKeyAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!env.API_KEY) {
    next();
    return;
  }

  // Keep health checks public for container/load-balancer probes
  if (req.path === "/health" || req.path.startsWith("/health/")) {
    next();
    return;
  }

  const provided = extractToken(req);
  if (!provided || !constantTimeMatch(provided, env.API_KEY)) {
    sendError(res, 401, "Unauthorized: valid API key required", "UNAUTHORIZED");
    return;
  }

  next();
}

