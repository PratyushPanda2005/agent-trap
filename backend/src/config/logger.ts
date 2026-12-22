import pino from "pino";
import { env } from "./env";

export const logger = pino({
  name: "agenttrap-backend",
  level: env.LOG_LEVEL,
  ...(env.NODE_ENV === "development"
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
          },
        },
      }
    : {}),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "DATABASE_URL",
      "password",
    ],
    censor: "[REDACTED]",
  },
});

