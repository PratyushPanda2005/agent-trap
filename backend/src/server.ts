import app from "./app";
import { disconnectDatabase } from "./config/database";
import { env } from "./config/env";
import { logger } from "./config/logger";

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(
    {
      port: env.PORT,
      environment: env.NODE_ENV,
      frontendUrl: env.FRONTEND_URL,
    },
    `AgentTrap backend listening at http://localhost:${env.PORT}`,
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "Shutting down AgentTrap backend...");

  server.close(async (err) => {
    if (err) {
      logger.error({ err }, "Error closing HTTP server");
      process.exit(1);
    }

    try {
      await disconnectDatabase();
      logger.info("Database connection closed");
      process.exit(0);
    } catch (dbErr) {
      logger.error({ err: dbErr }, "Error disconnecting database");
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

