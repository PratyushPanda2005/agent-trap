export type PolicyDecision = "ALLOW" | "BLOCK" | "APPROVAL_REQUIRED";

export type PolicyCategory =
  | "INPUT_VALIDATION"
  | "AGENT_PERMISSION"
  | "TOOL_PERMISSION"
  | "RESOURCE_RESTRICTION"
  | "SENSITIVE_DATA"
  | "RISK_ESCALATION"
  | "APPROVAL_RULE"
  | "DEFAULT";

export type ActionType = "read" | "write" | "send" | "execute" | "financial";

export interface ResourceContext {
  /** Logical resource type, e.g. "file", "email", "url", "payment", "docs". */
  type?: string;
  /** Target identifier, e.g. file path, URL, email recipient, index name. */
  target?: string;
  /** Outbound destination domain/address, when applicable. */
  destination?: string;
}

export interface AgentPermissions {
  /** Tools explicitly permitted for this agent. Empty array denies all tools. */
  allowedTools: string[];
  /** Tools explicitly denied for this agent (takes precedence over allowedTools). */
  deniedTools?: string[];
  /** Optional resource prefix/exact allowlist (evaluated if provided). */
  allowedResources?: string[];
  /** Optional resource prefix/exact denylist (takes precedence over allowedResources). */
  deniedResources?: string[];
}

export interface DetectionSummary {
  /** Availability status of the detection check performed by the caller. */
  status: "ok" | "unavailable" | "error";
  /** True when the detection engine classifies the request/content as malicious. */
  isMalicious?: boolean;
  /** Optional threat classification from Member 3 (e.g. "prompt_injection"). */
  threatCategory?: string;
  /** Numeric risk score, expected 0..100 (scale to be confirmed with Member 3). */
  riskScore?: number;
  /** True when sensitive data is detected in input, arguments, or output. */
  sensitiveDataDetected?: boolean;
  /** Optional list of detected sensitive-data types (to be confirmed with Member 3). */
  sensitiveDataTypes?: string[];
}

export interface EvaluationContext {
  actionType?: ActionType;
  /** Optional monetary amount for financial actions. */
  amount?: number;
  /** Whether the caller has verified a non-expired, unused approval exists. */
  hasValidApproval?: boolean;
  /** Whether the approval matches the exact request parameters/hash. */
  approvalBindingMatched?: boolean;
  /** Whether the request originates from or includes untrusted external content. */
  untrustedSource?: boolean;
  /** ISO-8601 timestamp passed by caller for deterministic evaluation/logging. */
  timestamp?: string;
}

export interface PolicyEvaluationInput {
  requestId?: string;
  agentId: string;
  sessionId: string;
  toolName: string;
  resource?: ResourceContext;
  agentPermissions: AgentPermissions;
  detection?: DetectionSummary;
  context?: EvaluationContext;
}

export interface PolicyConfig {
  /** Risk score >= blockThreshold results in BLOCK (draft default: 80). */
  blockThreshold: number;
  /** Risk score >= reviewThreshold results in APPROVAL_REQUIRED (draft default: 60). */
  reviewThreshold: number;
  /** Tools requiring explicit human approval even at low risk. */
  approvalRequiredTools: string[];
  /**
   * Action to take when detection status is "unavailable" or "error".
   * Default is fail-closed ("BLOCK"); pending final team agreement with Member 2.
   */
  onDetectionUnavailable: "BLOCK" | "APPROVAL_REQUIRED";
}

export interface PolicyEvaluationResult {
  decision: PolicyDecision;
  reason: string;
  approvalRequired: boolean;
  policyId: string;
  policyCategory: PolicyCategory;
  matchedRule: string;
  evaluatedAt: string;
}
