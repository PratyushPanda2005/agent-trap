import { z } from "zod";
import { paginationQuerySchema } from "../utils/pagination";

export const idParamSchema = z.object({
  id: z.string().min(1),
});

export const agentSessionParamSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
});

export const createAgentSessionBodySchema = z.object({
  metadata: z.record(z.unknown()).optional(),
});

export const agentStatusSchema = z.enum(["ACTIVE", "PAUSED", "DISABLED"]);

export const listAgentsQuerySchema = paginationQuerySchema.extend({
  status: agentStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export const createAgentBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens"),
  description: z.string().trim().max(500).optional(),
  environment: z.string().trim().min(2).max(50).optional(),
  status: agentStatusSchema.optional(),
  allowedTools: z.array(z.string().trim().min(1)).optional(),
  deniedTools: z.array(z.string().trim().min(1)).optional(),
  allowedResources: z.array(z.string().trim().min(1)).optional(),
});

export const updateAgentBodySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    environment: z.string().trim().min(2).max(50).optional(),
    status: agentStatusSchema.optional(),
    allowedTools: z.array(z.string().trim().min(1)).optional(),
    deniedTools: z.array(z.string().trim().min(1)).optional(),
    allowedResources: z.array(z.string().trim().min(1)).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

