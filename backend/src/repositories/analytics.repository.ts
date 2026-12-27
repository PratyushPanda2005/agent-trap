import { prisma } from "../config/database";

export async function getAnalyticsSnapshot(hours: number) {
  const now = Date.now();
  const windowMs = hours * 3600000;
  const since = new Date(now - windowMs);

  const [
    recentEvents,
    pendingApprovals,
    totalAgents,
    sampleEvents,
    recentActivity,
  ] = await Promise.all([
    prisma.securityEvent.findMany({
      where: { occurredAt: { gte: since } },
      select: {
        id: true,
        agentId: true,
        severity: true,
        riskScore: true,
        decision: true,
        occurredAt: true,
      },
      orderBy: { occurredAt: "asc" },
    }),
    prisma.approval.count({ where: { status: "PENDING" } }),
    prisma.agent.count(),
    prisma.securityEvent.count({
      where: {
        occurredAt: { gte: since },
        toolCall: { threatAnalysis: { source: "seed-fixture" } },
      },
    }),
    prisma.securityEvent.findMany({
      where: { occurredAt: { gte: since } },
      take: 5,
      orderBy: { occurredAt: "desc" },
      include: {
        agent: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);

  return {
    now,
    windowMs,
    recentEvents,
    pendingApprovals,
    totalAgents,
    sampleEvents,
    recentActivity,
  };
}

