import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { sendError } from "../utils/api-response";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode = 500,
    code = "INTERNAL_ERROR",
    isOperational = true,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    sendError(res, 400, "Validation failed", "VALIDATION_ERROR", {
      issues: err.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error({ err }, "Non-operational application error");
    }
    sendError(res, err.statusCode, err.message, err.code);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      sendError(res, 409, "Resource already exists", "CONFLICT");
      return;
    }
    if (err.code === "P2025") {
      sendError(res, 404, "Resource not found", "NOT_FOUND");
      return;
    }
    if (err.code === "P2003") {
      sendError(res, 400, "Invalid resource reference", "INVALID_REFERENCE");
      return;
    }
    logger.error({ code: err.code }, "Database request error");
    sendError(res, 500, "Database operation failed", "DATABASE_ERROR");
    return;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    logger.error("Database initialization error");
    sendError(res, 503, "Database is unavailable", "DATABASE_UNAVAILABLE");
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    sendError(res, 400, "Invalid JSON payload", "INVALID_JSON");
    return;
  }

  logger.error({ err }, "Unhandled error");

  const message =
    env.NODE_ENV === "production"
      ? "Internal server error"
      : err instanceof Error
        ? err.message
        : "Internal server error";

  sendError(res, 500, message, "INTERNAL_ERROR");
}
