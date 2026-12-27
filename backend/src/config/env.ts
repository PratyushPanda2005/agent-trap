import dotenv from "dotenv";
import { z } from "zod";

// Tests set their own configuration, so a developer's keys cannot change results.
if (!process.env.NODE_TEST_CONTEXT) dotenv.config();

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5050),
  /** Loopback by default, so a development server is not reachable from the network. */
  HOST: z.string().default("127.0.0.1"),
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
  /** mock and unavailable exist for tests and offline work only. */
  DETECTION_MODE: z.enum(["mock", "live", "unavailable"]).default("live"),
  DETECTION_SERVICE_URL: z.string().url().default("http://localhost:8000"),
  DETECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(10000),
  DETECTION_UNAVAILABLE_DECISION: z
    .enum(["BLOCK", "APPROVAL_REQUIRED"])
    .default("BLOCK"),
  APPROVAL_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  MOCK_MCP_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  MCP_TOOL_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(5000),
  ALLOWED_EGRESS_DOMAINS: z.string().default("agenttrap.local"),
  DEFAULT_AGENT_SLUG: z.string().trim().min(1).default("research-agent"),
  /** Turns on named sign-in through Clerk, which replaces the shared API_KEY. */
  CLERK_SECRET_KEY: z.preprocess(emptyToUndefined, z.string().startsWith("sk_").optional()),
  /** Verified emails that are always administrators. Other roles are set in Clerk. */
  ADMIN_EMAILS: z
    .string()
    .default("")
    .transform((value) =>
      value.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean),
    ),
  /** Shared console key, used only without Clerk. */
  API_KEY: z.preprocess(emptyToUndefined, z.string().min(8).optional()),
  /** One key per agent: "research-agent=key1,finance-agent=key2". */
  AGENT_KEYS: z
    .string()
    .default("")
    .transform((value, ctx) => {
      const keys: Record<string, string> = {};
      for (const pair of value.split(",").map((item) => item.trim()).filter(Boolean)) {
        const split = pair.indexOf("=");
        const slug = pair.slice(0, split).trim();
        const key = pair.slice(split + 1).trim();
        if (split < 1 || key.length < 8 || keys[slug] || Object.values(keys).includes(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "expected unique agent=key pairs with keys of 8 or more characters",
          });
          return z.NEVER;
        }
        keys[slug] = key;
      }
      return keys;
    }),
}).superRefine((value, ctx) => {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (value.API_KEY && Object.values(value.AGENT_KEYS).includes(value.API_KEY)) {
    fail("AGENT_KEYS", "an agent key must differ from API_KEY, or the agent could approve its own calls");
  }
  if (value.NODE_ENV === "production") {
    if (!value.API_KEY && !value.CLERK_SECRET_KEY) {
      fail("CLERK_SECRET_KEY", "this or API_KEY is required in production");
    }
    if (value.DETECTION_MODE !== "live") fail("DETECTION_MODE", "must be live in production");
  }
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

