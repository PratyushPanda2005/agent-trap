import { Router } from "express";
import { getDbHealth, getHealth } from "../controllers/health.controller";

const healthRouter = Router();

healthRouter.get("/", getHealth);
healthRouter.get("/db", getDbHealth);

export default healthRouter;

