import pino from "pino";
import { env } from "./env";

const STDERR = 2;

// Logs go to stderr because the stdio MCP gateway uses stdout for its protocol.
const options: pino.LoggerOptions = {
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
            destination: STDERR,
          },
        },
      }
    : {}),
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-api-key"]',
      "DATABASE_URL",
      "password",
    ],
    censor: "[REDACTED]",
  },
};

export const logger = options.transport
  ? pino(options)
  : pino(options, pino.destination(STDERR));
