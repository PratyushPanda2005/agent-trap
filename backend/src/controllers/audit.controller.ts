import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import * as auditService from "../services/audit.service";
import { sendPaginated } from "../utils/api-response";
import type { listAuditLogsQuerySchema } from "../validators/audit.validator";

export async function listAuditLogs(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<
      typeof listAuditLogsQuerySchema
    >;
    const result = await auditService.listAuditLogs(query);
    sendPaginated(res, "Audit logs retrieved", result.items, result.meta);
  } catch (error) {
    next(error);
  }
}

