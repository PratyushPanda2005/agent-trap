import { PrismaClient } from "@prisma/client";
import { env } from "./env";
import { logger } from "./logger";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export interface DatabaseCheckResult {
  connected: boolean;
  configured: boolean;
  latencyMs?: number;
}

export async function checkDatabaseConnection(): Promise<DatabaseCheckResult> {
  if (!env.DATABASE_URL) {
    return { connected: false, configured: false };
  }

  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      connected: true,
      configured: true,
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    logger.warn(
      { err: error instanceof Error ? error.name : "DatabaseError" },
      "Database connectivity check failed",
    );
    return {
      connected: false,
      configured: true,
      latencyMs: Date.now() - start,
    };
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

