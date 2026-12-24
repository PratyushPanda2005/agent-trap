import { env } from "../config/env";

export type GatewayDecision = "ALLOW" | "BLOCK" | "APPROVAL_REQUIRED";

export interface DetectionContext {
  available: boolean;
  isMalicious?: boolean;
  threatType?: string;
  riskScore?: number;
  explanation?: string;
}

export interface AgentPermissionContext {
  id: string;
  status: string;
  allowedTools: string[];
  deniedTools: string[];
  allowedResources: string[];
}

export interface PolicyEvaluationInput {
  agent: AgentPermissionContext;
  sessionId?: string;
  toolName: string;
  resource?: string;
  arguments: Record<string, unknown>;
  detection: DetectionContext;
  activePolicy?: {
    id: string;
    name: string;
    category: string;
    reviewThreshold: number;
    blockThreshold: number;
  } | null;
}

export interface PolicyEvaluationResult {
  decision: GatewayDecision;
  requiresApproval: boolean;
  reason: string;
  policyId: string;
  policyCategory: string;
  matchedRule: string;
  evaluatedAt: Date;
  riskScore: number;
}

export type ExternalPolicyEvaluator = (
  input: PolicyEvaluationInput,
) => Promise<PolicyEvaluationResult> | PolicyEvaluationResult;

let registeredPolicyEvaluator: ExternalPolicyEvaluator | null = null;

/**
 * Allows Member 4's `policy/` package to register its `evaluatePolicy()`
 * implementation directly in-process once wired into the workspace.
 */
export function registerPolicyEvaluator(evaluator: ExternalPolicyEvaluator): void {
  registeredPolicyEvaluator = evaluator;
}

export async function evaluatePolicy(
  input: PolicyEvaluationInput,
): Promise<PolicyEvaluationResult> {
  if (registeredPolicyEvaluator) {
    return registeredPolicyEvaluator(input);
  }

  const evaluatedAt = new Date();
  const policyId = input.activePolicy?.id ?? "default-policy";
  const defaultCategory = input.activePolicy?.category ?? "risk_threshold";
  const reviewThreshold = input.activePolicy?.reviewThreshold ?? 60;
  const blockThreshold = input.activePolicy?.blockThreshold ?? 80;

  if (input.agent.status !== "ACTIVE") {
    return {
      decision: "BLOCK",
      requiresApproval: false,
      reason: `Agent status is ${input.agent.status}; tool execution is not permitted.`,
      policyId,
      policyCategory: "agent_status",
      matchedRule: "agent.status.active",
      evaluatedAt,
      riskScore: input.detection.riskScore ?? 100,
    };
  }

  if (input.agent.deniedTools.includes(input.toolName)) {
    return {
      decision: "BLOCK",
      requiresApproval: false,
      reason: `Tool "${input.toolName}" is explicitly denied for this agent.`,
      policyId,
      policyCategory: "tool_permission",
      matchedRule: "agent.deniedTools",
      evaluatedAt,
      riskScore: input.detection.riskScore ?? 90,
    };
  }

  if (
    input.agent.allowedTools.length > 0 &&
    !input.agent.allowedTools.includes(input.toolName)
  ) {
    return {
      decision: "BLOCK",
      requiresApproval: false,
      reason: `Tool "${input.toolName}" is not in the agent's allowlist.`,
      policyId,
      policyCategory: "tool_permission",
      matchedRule: "agent.allowedTools",
      evaluatedAt,
      riskScore: input.detection.riskScore ?? 85,
    };
  }

  if (
    input.resource &&
    input.agent.allowedResources.length > 0 &&
    !input.agent.allowedResources.some((prefix) =>
      input.resource!.startsWith(prefix),
    )
  ) {
    return {
      decision: "BLOCK",
      requiresApproval: false,
      reason: `Resource "${input.resource}" is outside the agent's allowed resources.`,
      policyId,
      policyCategory: "resource_restriction",
      matchedRule: "agent.allowedResources",
      evaluatedAt,
      riskScore: input.detection.riskScore ?? 84,
    };
  }

  // Fail-closed handling when the Python detection service is unavailable.
  // Controlled via DETECTION_UNAVAILABLE_DECISION (default: BLOCK).
  if (!input.detection.available) {
    const fallbackDecision = env.DETECTION_UNAVAILABLE_DECISION;
    return {
      decision: fallbackDecision,
      requiresApproval: fallbackDecision === "APPROVAL_REQUIRED",
      reason:
        fallbackDecision === "BLOCK"
          ? "Detection service unavailable; fail-closed policy blocked execution."
          : "Detection service unavailable; human approval required before execution.",
      policyId,
      policyCategory: "detection_fallback",
      matchedRule: `detection.unavailable.${fallbackDecision.toLowerCase()}`,
      evaluatedAt,
      riskScore: 100,
    };
  }

  const riskScore = input.detection.riskScore ?? 0;

  if (input.detection.isMalicious || riskScore >= blockThreshold) {
    return {
      decision: "BLOCK",
      requiresApproval: false,
      reason:
        input.detection.explanation ??
        `Risk score ${riskScore} meets or exceeds block threshold (${blockThreshold}).`,
      policyId,
      policyCategory: defaultCategory,
      matchedRule: input.detection.isMalicious
        ? "detection.malicious"
        : "risk.blockThreshold",
      evaluatedAt,
      riskScore,
    };
  }

  if (riskScore >= reviewThreshold) {
    return {
      decision: "APPROVAL_REQUIRED",
      requiresApproval: true,
      reason:
        input.detection.explanation ??
        `Risk score ${riskScore} meets or exceeds review threshold (${reviewThreshold}).`,
      policyId,
      policyCategory: defaultCategory,
      matchedRule: "risk.reviewThreshold",
      evaluatedAt,
      riskScore,
    };
  }

  return {
    decision: "ALLOW",
    requiresApproval: false,
    reason:
      input.detection.explanation ??
      `Risk score ${riskScore} is below review threshold (${reviewThreshold}).`,
    policyId,
    policyCategory: defaultCategory,
    matchedRule: "risk.allow",
    evaluatedAt,
    riskScore,
  };
}

