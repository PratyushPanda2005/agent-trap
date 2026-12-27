import { expireStaleApprovals } from "../repositories/approvals.repository";
import { getAnalyticsSnapshot } from "../repositories/analytics.repository";

const BUCKETS = 24;

export async function getDashboardAnalytics(hours: number) {
  await expireStaleApprovals();
  const {
    now,
    windowMs,
    recentEvents,
    pendingApprovals,
    totalAgents,
    sampleEvents,
    recentActivity,
  } = await getAnalyticsSnapshot(hours);

  const threats = recentEvents.filter((event) => event.riskScore >= 50);
  const blockedCount = recentEvents.filter(
    (event) => event.decision === "BLOCKED",
  ).length;
  const activeAgentIds = new Set(recentEvents.map((event) => event.agentId));

  const bucketMs = windowMs / BUCKETS;
  const severityTimeline = Array.from({ length: BUCKETS }, (_, index) => {
    const startMs = now - windowMs + index * bucketMs;
    const endMs = startMs + bucketMs;
    const label = new Date(startMs).toISOString().slice(11, 16);

    const bucketThreats = threats.filter((event) => {
      const ts = event.occurredAt.getTime();
      return ts >= startMs && ts < endMs;
    });

    return {
      label,
      start: new Date(startMs).toISOString(),
      CRITICAL: bucketThreats.filter((e) => e.severity === "CRITICAL").length,
      HIGH: bucketThreats.filter((e) => e.severity === "HIGH").length,
      MEDIUM: bucketThreats.filter((e) => e.severity === "MEDIUM").length,
      LOW: bucketThreats.filter((e) => e.severity === "LOW").length,
    };
  });

  return {
    windowHours: hours,
    metrics: {
      activeAgents: activeAgentIds.size,
      totalAgents,
      toolCalls: recentEvents.length,
      threatsDetected: threats.length,
      actionsBlocked: blockedCount,
      pendingApprovals,
      sampleEvents,
    },
    severityTimeline,
    recentActivity,
  };
}

