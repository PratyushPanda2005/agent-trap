import { z } from "zod";

export const listPoliciesQuerySchema = z.object({
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const createPolicyBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional(),
    reviewThreshold: z.number().int().min(1).max(99).default(60),
    blockThreshold: z.number().int().min(2).max(100).default(80),
    agentId: z.string().min(1).nullable().optional(),
    toolName: z.string().trim().min(1).max(120).nullable().optional(),
    isActive: z.boolean().default(true),
    rules: z.record(z.unknown()).optional(),
  })
  .refine((data) => data.reviewThreshold < data.blockThreshold, {
    message: "reviewThreshold must be less than blockThreshold",
    path: ["reviewThreshold"],
  });

export const updatePolicyBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    reviewThreshold: z.number().int().min(1).max(99).optional(),
    blockThreshold: z.number().int().min(2).max(100).optional(),
    agentId: z.string().min(1).nullable().optional(),
    toolName: z.string().trim().min(1).max(120).nullable().optional(),
    isActive: z.boolean().optional(),
    rules: z.record(z.unknown()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

