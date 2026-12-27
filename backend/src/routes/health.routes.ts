import { Router } from "express";
import { getDbHealth, getHealth, getIntegrations } from "../controllers/health.controller";

const healthRouter = Router();

healthRouter.get("/", getHealth);
healthRouter.get("/db", getDbHealth);
healthRouter.get("/integrations", getIntegrations);

export default healthRouter;

