import { z } from "zod";

// Risk scores and resources are deliberately not accepted from the caller:
// the gateway derives both itself.
export const interceptToolCallBodySchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  toolName: z.string().trim().min(1).max(120),
  arguments: z.record(z.unknown()).default({}),
  untrustedContent: z.string().max(50000).optional(),
});

/** Empty body runs the stored request; otherwise the payload must match it. */
export const executeApprovedBodySchema = z.union([
  z
    .object({
      agentId: z.string().min(1),
      toolName: z.string().trim().min(1).max(120),
      arguments: z.record(z.unknown()).default({}),
    })
    .strict(),
  z.object({}).strict(),
]);
