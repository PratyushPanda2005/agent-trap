import { z } from "zod";
import { paginationQuerySchema } from "../utils/pagination";
import { policyDecisionSchema } from "./events.validator";

export const listAuditLogsQuerySchema = paginationQuerySchema.extend({
  agentId: z.string().min(1).optional(),
  eventId: z.string().min(1).optional(),
  decision: policyDecisionSchema.optional(),
  action: z.string().trim().max(100).optional(),
  search: z.string().trim().max(120).optional(),
});

