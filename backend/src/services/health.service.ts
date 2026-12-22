import { checkDatabaseConnection } from "../config/database";
import { env } from "../config/env";
import type { DatabaseHealth, ServiceHealth } from "../types/common.types";

const SERVICE_NAME = "agenttrap-backend";

export function getServiceHealth(): ServiceHealth {
  return {
    service: SERVICE_NAME,
    status: "healthy",
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

export async function getDatabaseHealth(): Promise<DatabaseHealth> {
  const result = await checkDatabaseConnection();

  if (result.connected) {
    return {
      service: SERVICE_NAME,
      status: "healthy",
      database: "connected",
      latencyMs: result.latencyMs,
      timestamp: new Date().toISOString(),
    };
  }

  return {
    service: SERVICE_NAME,
    status: "unavailable",
    database: result.configured ? "unreachable" : "not_configured",
    ...(result.latencyMs !== undefined ? { latencyMs: result.latencyMs } : {}),
    timestamp: new Date().toISOString(),
  };
}

