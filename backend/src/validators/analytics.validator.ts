import { z } from "zod";

export const dashboardAnalyticsQuerySchema = z.object({
  hours: z.coerce.number().int().min(1).max(168).default(24),
});

