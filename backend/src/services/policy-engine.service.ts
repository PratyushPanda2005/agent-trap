import {
  evaluatePolicy as evaluate,
  type ActionType,
  type PolicyEvaluationResult,
  type ResourceContext,
} from "@agenttrap/policy";
import type { Agent, Policy } from "@prisma/client";
import { env } from "../config/env";
import type { Detection } from "./detection.service";

export type GatewayDecision = PolicyEvaluationResult["decision"];

export interface GatewayEvaluationInput {
  agent: Pick<
    Agent,
    "slug" | "status" | "allowedTools" | "deniedTools" | "allowedResources" | "permissions"
  >;
  sessionId: string;
  toolName: string;
  actionType: ActionType;
  resource: ResourceContext;
  detection: Detection;
  policy: Pick<Policy, "reviewThreshold" | "blockThreshold" | "rules"> | null;
  /** True only when a live, unused approval bound to this exact request was verified. */
  approved?: boolean;
}

function stringList(source: unknown, key: string): string[] | undefined {
  if (source === null || typeof source !== "object") return undefined;
  const value = (source as Record<string, unknown>)[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined;
}

/**
 * Maps gateway records onto the shared policy package. Empty permission lists
 * deny: an agent gets only what it was explicitly granted.
 */
export function evaluatePolicy(input: GatewayEvaluationInput): PolicyEvaluationResult {
  if (input.agent.status !== "ACTIVE") {
    return {
      decision: "BLOCK",
      reason: `Agent is ${input.agent.status.toLowerCase()}; its tool calls are not permitted.`,
      approvalRequired: false,
      policyId: "POL-AGENT-001",
      policyCategory: "AGENT_PERMISSION",
      matchedRule: "agent_not_active",
      evaluatedAt: new Date().toISOString(),
    };
  }

  const { detection } = input;
  return evaluate(
    {
      // Only identifies the agent in reasons people read.
      agentId: input.agent.slug,
      sessionId: input.sessionId,
      toolName: input.toolName,
      resource: input.resource,
      agentPermissions: {
        allowedTools: input.agent.allowedTools,
        deniedTools: input.agent.deniedTools,
        allowedResources: input.agent.allowedResources,
        deniedResources: stringList(input.agent.permissions, "deniedResources"),
      },
      detection:
        detection.status === "ok"
          ? {
              status: "ok",
              isMalicious: detection.isMalicious,
              threatCategory: detection.threatType,
              riskScore: detection.riskScore,
              sensitiveDataDetected: detection.sensitiveDataDetected,
              sensitiveDataTypes: detection.sensitiveDataTypes,
            }
          : { status: detection.status },
      context: {
        actionType: input.actionType,
        hasValidApproval: input.approved === true,
        approvalBindingMatched: input.approved === true,
      },
    },
    {
      reviewThreshold: input.policy?.reviewThreshold,
      blockThreshold: input.policy?.blockThreshold,
      approvalRequiredTools: stringList(input.policy?.rules, "approvalRequiredTools"),
      onDetectionUnavailable: env.DETECTION_UNAVAILABLE_DECISION,
    },
  );
}
