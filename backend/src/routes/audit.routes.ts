import { Router } from "express";
import * as auditController from "../controllers/audit.controller";
import { validateRequest } from "../middleware/validation.middleware";
import { listAuditLogsQuerySchema } from "../validators/audit.validator";

const auditRouter = Router();

auditRouter.get(
  "/",
  validateRequest({ query: listAuditLogsQuerySchema }),
  auditController.listAuditLogs,
);

export default auditRouter;

