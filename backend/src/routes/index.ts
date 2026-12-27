import { Router } from "express";
import agentsRouter from "./agents.routes";
import analyticsRouter from "./analytics.routes";
import approvalsRouter from "./approvals.routes";
import auditRouter from "./audit.routes";
import eventsRouter from "./events.routes";
import gatewayRouter from "./gateway.routes";
import healthRouter from "./health.routes";
import policiesRouter from "./policies.routes";
import simulatorRouter from "./simulator.routes";
import threatsRouter from "./threats.routes";
import toolCallsRouter from "./tool-calls.routes";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/agents", agentsRouter);
apiRouter.use("/events", eventsRouter);
apiRouter.use("/threats", threatsRouter);
apiRouter.use("/tool-calls", toolCallsRouter);
apiRouter.use("/approvals", approvalsRouter);
apiRouter.use("/policies", policiesRouter);
apiRouter.use("/audit-logs", auditRouter);
apiRouter.use("/analytics", analyticsRouter);
apiRouter.use("/gateway", gatewayRouter);
apiRouter.use("/simulator", simulatorRouter);

export default apiRouter;
