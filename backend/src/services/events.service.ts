import type { PolicyDecision, Prisma, Severity } from "@prisma/client";
import { AppError } from "../middleware/error.middleware";
import * as eventsRepo from "../repositories/events.repository";
import * as policiesRepo from "../repositories/policies.repository";
import { buildPaginatedResult } from "../utils/pagination";
import { redact } from "../utils/redact";

export function deriveSeverity(riskScore: number): Severity {
  if (riskScore >= 90) return "CRITICAL";
  if (riskScore >= 80) return "HIGH";
  if (riskScore >= 50) return "MEDIUM";
  return "LOW";
}

export function evaluateThresholds(
  riskScore: number,
  reviewThreshold: number,
  blockThreshold: number,
): PolicyDecision {
  if (riskScore >= blockThreshold) return "BLOCKED";
  if (riskScore >= reviewThreshold) return "REVIEW";
  return "ALLOWED";
}

export async function listEvents(filter: eventsRepo.EventListFilter) {
  const { items, total } = await eventsRepo.findEvents(filter);
  return buildPaginatedResult(redact(items), filter.page, filter.limit, total);
}

export async function listThreats(filter: eventsRepo.EventListFilter) {
  const minRisk = filter.minRisk ?? 50;
  const { items, total } = await eventsRepo.findEvents({ ...filter, minRisk });
  return buildPaginatedResult(redact(items), filter.page, filter.limit, total);
}

export async function getEvent(id: string) {
  const event = await eventsRepo.findEventById(id);
  if (!event) {
    throw new AppError("Security event not found", 404, "NOT_FOUND");
  }
  return redact(event);
}

export async function createEvent(input: {
  agentId: string;
  sessionId?: string;
  eventType: string;
  toolName: string;
  summary: string;
  riskScore: number;
  isMalicious?: boolean;
  threatType?: string;
  arguments?: Record<string, unknown>;
  resource?: string;
}) {
  const policy = await policiesRepo.findActiveDefaultPolicy();
  const reviewThreshold = policy?.reviewThreshold ?? 60;
  const blockThreshold = policy?.blockThreshold ?? 80;
  const severity = deriveSeverity(input.riskScore);
  const decision = evaluateThresholds(
    input.riskScore,
    reviewThreshold,
    blockThreshold,
  );

  return eventsRepo.createEventWithRelations({
    agentId: input.agentId,
    sessionId: input.sessionId,
    policyId: policy?.id,
    eventType: input.eventType,
    toolName: input.toolName,
    summary: input.summary,
    severity,
    riskScore: input.riskScore,
    decision,
    reviewThreshold,
    isMalicious: input.isMalicious ?? input.riskScore >= 80,
    threatType:
      input.threatType ?? input.eventType.toLowerCase().replace(/\s+/g, "_"),
    arguments: input.arguments as Prisma.InputJsonValue | undefined,
    resource: input.resource,
  });
}

export async function listToolCalls(filter: eventsRepo.ToolCallListFilter) {
  const { items, total } = await eventsRepo.findToolCalls(filter);
  return buildPaginatedResult(redact(items), filter.page, filter.limit, total);
}

