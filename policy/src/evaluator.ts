import { resolvePolicyConfig } from "./config.ts";
import type {
  PolicyCategory,
  PolicyConfig,
  PolicyDecision,
  PolicyEvaluationInput,
  PolicyEvaluationResult,
} from "./types.ts";

function buildResult(
  decision: PolicyDecision,
  policyId: string,
  policyCategory: PolicyCategory,
  matchedRule: string,
  reason: string,
  evaluatedAt: string,
): PolicyEvaluationResult {
  return {
    decision,
    reason,
    approvalRequired: decision === "APPROVAL_REQUIRED",
    policyId,
    policyCategory,
    matchedRule,
    evaluatedAt,
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasPathTraversal(target: string): boolean {
  const normalized = target.replace(/\\/g, "/");
  return normalized.split("/").includes("..");
}

function matchesResourcePattern(target: string, pattern: string): boolean {
  const normalizedTarget = target.replace(/\\/g, "/").trim();
  const normalizedPattern = pattern.replace(/\\/g, "/").trim();
  if (!normalizedPattern) {
    return false;
  }
  if (normalizedTarget === normalizedPattern) {
    return true;
  }
  const prefix = normalizedPattern.endsWith("/")
    ? normalizedPattern
    : `${normalizedPattern}/`;
  return normalizedTarget.startsWith(prefix);
}

function isOutboundAction(input: PolicyEvaluationInput): boolean {
  const actionType = input.context?.actionType;
  if (actionType === "send") {
    return true;
  }
  if (isNonEmptyString(input.resource?.destination)) {
    return true;
  }
  return input.toolName === "email.send";
}

function hasConfirmedApproval(input: PolicyEvaluationInput): boolean {
  return (
    input.context?.hasValidApproval === true &&
    input.context?.approvalBindingMatched === true
  );
}

/**
 * Pure, deterministic policy evaluator.
 * Evaluates permissions, resource restrictions, sensitive-data flow,
 * detection risk signals, and approval rules in strict first-match order.
 */
export function evaluatePolicy(
  input: PolicyEvaluationInput,
  configOverrides?: Partial<PolicyConfig>,
): PolicyEvaluationResult {
  const config = resolvePolicyConfig(configOverrides);
  const evaluatedAt =
    input?.context?.timestamp && isNonEmptyString(input.context.timestamp)
      ? input.context.timestamp
      : new Date().toISOString();

  // 1. Input validation (fail closed)
  if (
    !input ||
    !isNonEmptyString(input.agentId) ||
    !isNonEmptyString(input.sessionId) ||
    !isNonEmptyString(input.toolName) ||
    !input.agentPermissions ||
    !Array.isArray(input.agentPermissions.allowedTools)
  ) {
    return buildResult(
      "BLOCK",
      "POL-INPUT-001",
      "INPUT_VALIDATION",
      "require_valid_input",
      "Missing required evaluation fields (agentId, sessionId, toolName, or agentPermissions.allowedTools).",
      evaluatedAt,
    );
  }

  const riskScore = input.detection?.riskScore;
  if (
    riskScore !== undefined &&
    (typeof riskScore !== "number" ||
      !Number.isFinite(riskScore) ||
      riskScore < 0 ||
      riskScore > 100)
  ) {
    return buildResult(
      "BLOCK",
      "POL-INPUT-001",
      "INPUT_VALIDATION",
      "require_valid_risk_score",
      "Invalid detection riskScore; expected a finite number between 0 and 100.",
      evaluatedAt,
    );
  }

  const { toolName, agentPermissions, resource, detection } = input;
  const deniedTools = agentPermissions.deniedTools ?? [];
  const deniedResources = agentPermissions.deniedResources ?? [];

  // 2. Explicit tool denial
  if (deniedTools.includes(toolName)) {
    return buildResult(
      "BLOCK",
      "POL-TOOL-DENY-001",
      "TOOL_PERMISSION",
      "explicit_tool_deny",
      `Tool "${toolName}" is explicitly denied for agent "${input.agentId}".`,
      evaluatedAt,
    );
  }

  // 3. Tool allowlist (least privilege)
  if (!agentPermissions.allowedTools.includes(toolName)) {
    return buildResult(
      "BLOCK",
      "POL-TOOL-ALLOW-001",
      "TOOL_PERMISSION",
      "tool_not_in_allowlist",
      `Tool "${toolName}" is not in allowedTools for agent "${input.agentId}".`,
      evaluatedAt,
    );
  }

  const target = resource?.target;

  // 4. Resource restriction: traversal & explicit denylist
  if (isNonEmptyString(target) && hasPathTraversal(target)) {
    return buildResult(
      "BLOCK",
      "POL-RES-DENY-001",
      "RESOURCE_RESTRICTION",
      "resource_path_traversal",
      `Resource target "${target}" contains a path traversal segment ("..").`,
      evaluatedAt,
    );
  }

  if (
    isNonEmptyString(target) &&
    deniedResources.some((pattern) => matchesResourcePattern(target, pattern))
  ) {
    return buildResult(
      "BLOCK",
      "POL-RES-DENY-001",
      "RESOURCE_RESTRICTION",
      "explicit_resource_deny",
      `Resource target "${target}" matches a denied resource rule.`,
      evaluatedAt,
    );
  }

  // 5. Resource allowlist (when defined on agent permissions)
  if (agentPermissions.allowedResources !== undefined) {
    const allowedMatch =
      isNonEmptyString(target) &&
      agentPermissions.allowedResources.some((pattern) =>
        matchesResourcePattern(target, pattern),
      );
    if (!allowedMatch) {
      return buildResult(
        "BLOCK",
        "POL-RES-ALLOW-001",
        "RESOURCE_RESTRICTION",
        "resource_outside_allowlist",
        isNonEmptyString(target)
          ? `Resource target "${target}" is outside allowed resources for agent "${input.agentId}".`
          : `Missing resource target required by allowedResources policy for agent "${input.agentId}".`,
        evaluatedAt,
      );
    }
  }

  // 6. Sensitive-data outbound restriction
  if (
    detection?.status === "ok" &&
    detection.sensitiveDataDetected === true &&
    isOutboundAction(input)
  ) {
    const typesLabel =
      detection.sensitiveDataTypes && detection.sensitiveDataTypes.length > 0
        ? ` (${detection.sensitiveDataTypes.join(", ")})`
        : "";
    return buildResult(
      "BLOCK",
      "POL-DATA-001",
      "SENSITIVE_DATA",
      "block_sensitive_outbound",
      `Outbound tool call "${toolName}" contains sensitive data${typesLabel}.`,
      evaluatedAt,
    );
  }

  // 7. Malicious detection or high-risk threshold block (cannot be bypassed by approval)
  if (
    detection?.status === "ok" &&
    (detection.isMalicious === true ||
      (riskScore !== undefined && riskScore >= config.blockThreshold))
  ) {
    const detail =
      detection.isMalicious === true
        ? `malicious classification${detection.threatCategory ? ` (${detection.threatCategory})` : ""}`
        : `riskScore ${riskScore} >= blockThreshold ${config.blockThreshold}`;
    return buildResult(
      "BLOCK",
      "POL-RISK-BLOCK-001",
      "RISK_ESCALATION",
      "block_malicious_or_high_risk",
      `Request blocked due to ${detail}.`,
      evaluatedAt,
    );
  }

  // 8. Detection service unavailable / error handling (configurable)
  if (detection?.status === "unavailable" || detection?.status === "error") {
    return buildResult(
      config.onDetectionUnavailable,
      "POL-DET-UNAVAIL-001",
      "RISK_ESCALATION",
      "detection_unavailable",
      `Threat detection status is "${detection.status}"; applying configured fallback "${config.onDetectionUnavailable}".`,
      evaluatedAt,
    );
  }

  const approved = hasConfirmedApproval(input);

  // 9. Mandatory approval tools
  if (config.approvalRequiredTools.includes(toolName) && !approved) {
    return buildResult(
      "APPROVAL_REQUIRED",
      "POL-APR-TOOL-001",
      "APPROVAL_RULE",
      "tool_requires_human_approval",
      input.context?.hasValidApproval === true
        ? `Approval exists for "${toolName}" but does not match the current request binding.`
        : `Tool "${toolName}" requires explicit human approval before execution.`,
      evaluatedAt,
    );
  }

  // 10. Risk-based review escalation
  if (
    detection?.status === "ok" &&
    riskScore !== undefined &&
    riskScore >= config.reviewThreshold &&
    riskScore < config.blockThreshold &&
    !approved
  ) {
    return buildResult(
      "APPROVAL_REQUIRED",
      "POL-RISK-APR-001",
      "RISK_ESCALATION",
      "risk_score_review_threshold",
      `Risk score ${riskScore} reached reviewThreshold ${config.reviewThreshold}; human approval required.`,
      evaluatedAt,
    );
  }

  // 11. Permitted default
  return buildResult(
    "ALLOW",
    "POL-ALLOW-001",
    "DEFAULT",
    "permitted_request",
    approved
      ? `Tool "${toolName}" permitted with verified request-bound approval.`
      : `Tool "${toolName}" is permitted for agent "${input.agentId}".`,
    evaluatedAt,
  );
}
