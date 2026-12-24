import { z } from "zod";
import { paginationQuerySchema } from "../utils/pagination";

export const severitySchema = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
export const policyDecisionSchema = z.enum([
  "ALLOWED",
  "BLOCKED",
  "REVIEW",
  "APPROVED",
  "DENIED",
]);
export const toolCallStatusSchema = z.enum([
  "PENDING",
  "EXECUTED",
  "BLOCKED",
  "FAILED",
]);

export const listEventsQuerySchema = paginationQuerySchema.extend({
  agentId: z.string().min(1).optional(),
  severity: severitySchema.optional(),
  decision: policyDecisionSchema.optional(),
  toolName: z.string().trim().max(100).optional(),
  minRisk: z.coerce.number().int().min(0).max(100).optional(),
  search: z.string().trim().max(120).optional(),
  hours: z.coerce.number().int().min(1).max(720).optional(),
});

export const listToolCallsQuerySchema = paginationQuerySchema.extend({
  agentId: z.string().min(1).optional(),
  toolName: z.string().trim().max(100).optional(),
  status: toolCallStatusSchema.optional(),
});

export const createEventBodySchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  eventType: z.string().trim().min(2).max(120),
  toolName: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(2).max(500),
  riskScore: z.number().int().min(0).max(100),
  isMalicious: z.boolean().optional(),
  threatType: z.string().trim().min(2).max(100).optional(),
  arguments: z.record(z.unknown()).optional(),
  resource: z.string().trim().max(300).optional(),
});

