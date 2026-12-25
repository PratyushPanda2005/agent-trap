import { z } from "zod";

export const interceptToolCallBodySchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  toolName: z.string().trim().min(1).max(120),
  arguments: z.record(z.unknown()).default({}),
  resource: z.string().trim().max(300).optional(),
  untrustedContent: z.string().max(50000).optional(),
  detection: z
    .object({
      available: z.boolean().default(true),
      isMalicious: z.boolean().optional(),
      threatType: z.string().trim().min(1).max(100).optional(),
      riskScore: z.number().int().min(0).max(100).optional(),
      explanation: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const executeApprovedBodySchema = z.object({
  agentId: z.string().min(1),
  toolName: z.string().trim().min(1).max(120),
  arguments: z.record(z.unknown()).default({}),
  resource: z.string().trim().max(300).optional(),
});

