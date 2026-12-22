import { Router } from "express";
import healthRouter from "./health.routes";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);

// Future Phase routes will be mounted here:
// - /agents
// - /events
// - /threats
// - /approvals
// - /policies
// - /audit-logs
// - /gateway

export default apiRouter;

