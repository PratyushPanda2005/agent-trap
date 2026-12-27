import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { clerk, type Role } from "../services/clerk.service";
import { actorStorage } from "../utils/actor";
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

function findAgentByKey(token: string): string | undefined {
  return Object.entries(env.AGENT_KEYS).find(([, key]) => constantTimeMatch(token, key))?.[0];
}

const authEnabled = () =>
  Boolean(env.CLERK_SECRET_KEY || env.API_KEY) || Object.keys(env.AGENT_KEYS).length > 0;

const unauthorized = (res: Response) =>
  sendError(res, 401, "Sign in to continue", "UNAUTHORIZED");

/** Reviewers read everything and handle approvals. The rest needs an administrator. */
function isPermitted(role: Role, method: string, path: string): boolean {
  if (role === "admin" || method === "GET" || method === "HEAD") return true;
  return (
    method === "POST" &&
    (/^\/approvals\/[^/]+\/decision$/.test(path) ||
      /^\/gateway\/approvals\/[^/]+\/execute$/.test(path))
  );
}

/**
 * People sign in with Clerk, or with API_KEY when Clerk is not configured. An
 * agent key can only submit that agent's own tool calls, so an agent cannot
 * approve itself or edit policy.
 */
export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const path = req.path.replace(/\/+$/, "");
  // Keep health checks public for container/load-balancer probes
  if (!authEnabled() || path === "/health" || path === "/health/db") {
    next();
    return;
  }

  const token = extractToken(req);
  if (!token) {
    unauthorized(res);
    return;
  }

  const slug = findAgentByKey(token);
  if (slug) {
    if (req.method !== "POST" || path !== "/gateway/intercept") {
      sendError(res, 403, "Agent keys can only submit tool calls", "FORBIDDEN");
      return;
    }
    // The key decides who is calling, whatever the body claims.
    if (req.body && typeof req.body === "object") req.body.agentId = slug;
    next();
    return;
  }

  if (!env.CLERK_SECRET_KEY) {
    if (env.API_KEY && constantTimeMatch(token, env.API_KEY)) next();
    else unauthorized(res);
    return;
  }

  const userId = await clerk.verifyUserId(token);
  if (!userId) {
    unauthorized(res);
    return;
  }
  let person;
  try {
    person = await clerk.loadPerson(userId);
  } catch (error) {
    logger.error({ err: error instanceof Error ? error.message : "Error" }, "Clerk user lookup failed");
    sendError(res, 503, "Your access could not be checked. Try again shortly.", "AUTH_UNAVAILABLE");
    return;
  }
  if (!person.role) {
    sendError(
      res,
      403,
      `${person.email} has no access yet. Ask an administrator to give you a role.`,
      "NO_ACCESS",
    );
    return;
  }
  if (!isPermitted(person.role, req.method, path)) {
    sendError(res, 403, "Only an administrator can do this", "FORBIDDEN");
    return;
  }
  actorStorage.run(person.email, next);
}

/** Resolves which agent an MCP connection belongs to. */
export function agentAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!authEnabled()) {
    res.locals.agentId = req.header("x-agent-id") || env.DEFAULT_AGENT_SLUG;
    next();
    return;
  }
  const token = extractToken(req);
  const slug = token && findAgentByKey(token);
  if (!slug) {
    sendError(res, 401, "Unauthorized: valid agent key required", "UNAUTHORIZED");
    return;
  }
  res.locals.agentId = slug;
  next();
}
