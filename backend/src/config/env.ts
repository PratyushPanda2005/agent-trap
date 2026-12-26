import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z
    .string()
    .url()
    .refine(
      (value) =>
        value.startsWith("postgresql://") || value.startsWith("postgres://"),
      { message: "DATABASE_URL must be a PostgreSQL connection URL" },
    )
    .optional(),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  DETECTION_MODE: z.enum(["mock", "live", "unavailable"]).default("mock"),
  DETECTION_SERVICE_URL: z.string().url().optional(),
  DETECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(3000),
  DETECTION_UNAVAILABLE_DECISION: z
    .enum(["BLOCK", "APPROVAL_REQUIRED"])
    .default("BLOCK"),
  APPROVAL_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  MOCK_MCP_URL: z.string().url().optional(),
  MCP_TOOL_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(5000),
  ALLOWED_EGRESS_DOMAINS: z.string().default("agenttrap.local"),
  DEFAULT_AGENT_SLUG: z.string().trim().min(1).default("research-agent"),
  API_KEY: z.string().min(8).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = parsed.data;
export type Env = typeof env;

