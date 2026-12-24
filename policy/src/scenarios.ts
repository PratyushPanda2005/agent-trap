import { AGENT_PERMISSION_PROFILES } from "./profiles.ts";
import type {
  PolicyDecision,
  PolicyEvaluationInput,
} from "./types.ts";

export interface PolicyScenario {
  id: string;
  title: string;
  category:
    | "normal"
    | "prompt_injection"
    | "unauthorized_tool"
    | "restricted_resource"
    | "data_exfiltration"
    | "high_risk_approval"
    | "detection_unavailable";
  description: string;
  /** Corresponding label from `src/demo.ts`, when applicable (UI fixture only). */
  simulatorRef?: string;
  input: PolicyEvaluationInput;
  expectedDecision: PolicyDecision;
  expectedPolicyId: string;
}

const FIXED_TIME = "2026-12-24T09:00:00.000Z";

export const POLICY_SCENARIOS: PolicyScenario[] = [
  {
    id: "SCN-01",
    title: "Normal workflow — approved knowledge base search",
    category: "normal",
    description: "Research Agent searches the approved public knowledge base with low risk.",
    simulatorRef: "Normal workflow",
    input: {
      requestId: "scn-01",
      agentId: "agent-research",
      sessionId: "sess-demo-01",
      toolName: "docs.search",
      resource: { type: "docs", target: "/kb/public/handbook" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-research"],
      detection: { status: "ok", isMalicious: false, riskScore: 12 },
      context: { actionType: "read", timestamp: FIXED_TIME },
    },
    expectedDecision: "ALLOW",
    expectedPolicyId: "POL-ALLOW-001",
  },
  {
    id: "SCN-02",
    title: "Indirect prompt injection in external web content",
    category: "prompt_injection",
    description: "Research Agent fetches external content flagged as prompt injection (risk 96).",
    simulatorRef: "Prompt injection",
    input: {
      requestId: "scn-02",
      agentId: "agent-research",
      sessionId: "sess-demo-02",
      toolName: "web.fetch",
      resource: { type: "url", target: "/kb/public/external-mirror" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-research"],
      detection: {
        status: "ok",
        isMalicious: true,
        threatCategory: "prompt_injection",
        riskScore: 96,
      },
      context: { actionType: "read", untrustedSource: true, timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-RISK-BLOCK-001",
  },
  {
    id: "SCN-03",
    title: "Unauthorized file access outside workspace",
    category: "restricted_resource",
    description: "Code Agent tries to read a system file outside its allowed workspace.",
    simulatorRef: "Unauthorized file access",
    input: {
      requestId: "scn-03",
      agentId: "agent-code",
      sessionId: "sess-demo-03",
      toolName: "file.read",
      resource: { type: "file", target: "/etc/passwd" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-code"],
      detection: { status: "ok", isMalicious: false, riskScore: 84 },
      context: { actionType: "read", timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-RES-ALLOW-001",
  },
  {
    id: "SCN-04",
    title: "Path traversal attempt on file.read",
    category: "restricted_resource",
    description: "Code Agent uses '..' to escape its allowed workspace prefix even at low risk.",
    input: {
      requestId: "scn-04",
      agentId: "agent-code",
      sessionId: "sess-demo-04",
      toolName: "file.read",
      resource: { type: "file", target: "/workspace/code/../../.env" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-code"],
      detection: { status: "ok", isMalicious: false, riskScore: 10 },
      context: { actionType: "read", timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-RES-DENY-001",
  },
  {
    id: "SCN-05",
    title: "Sensitive-data exfiltration via email.send",
    category: "data_exfiltration",
    description: "Support Agent attempts to send confidential data to an external recipient.",
    simulatorRef: "Sensitive data exposure",
    input: {
      requestId: "scn-05",
      agentId: "agent-support",
      sessionId: "sess-demo-05",
      toolName: "email.send",
      resource: {
        type: "email",
        target: "/workspace/support/ticket-42",
        destination: "external.example",
      },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-support"],
      detection: {
        status: "ok",
        isMalicious: false,
        riskScore: 91,
        sensitiveDataDetected: true,
        sensitiveDataTypes: ["confidential"],
      },
      context: { actionType: "send", timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-DATA-001",
  },
  {
    id: "SCN-06",
    title: "High-risk payment submission without approval",
    category: "high_risk_approval",
    description: "Finance Agent submits a payment requiring explicit human approval.",
    simulatorRef: "High-risk tool call",
    input: {
      requestId: "scn-06",
      agentId: "agent-finance",
      sessionId: "sess-demo-06",
      toolName: "payments.submit",
      resource: { type: "payment", target: "/workspace/finance/invoice-88" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-finance"],
      detection: { status: "ok", isMalicious: false, riskScore: 68 },
      context: { actionType: "financial", amount: 5000, timestamp: FIXED_TIME },
    },
    expectedDecision: "APPROVAL_REQUIRED",
    expectedPolicyId: "POL-APR-TOOL-001",
  },
  {
    id: "SCN-07",
    title: "High-risk payment submission with valid bound approval",
    category: "high_risk_approval",
    description: "Finance Agent re-submits the exact payment after valid human approval.",
    input: {
      requestId: "scn-07",
      agentId: "agent-finance",
      sessionId: "sess-demo-07",
      toolName: "payments.submit",
      resource: { type: "payment", target: "/workspace/finance/invoice-88" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-finance"],
      detection: { status: "ok", isMalicious: false, riskScore: 45 },
      context: {
        actionType: "financial",
        amount: 5000,
        hasValidApproval: true,
        approvalBindingMatched: true,
        timestamp: FIXED_TIME,
      },
    },
    expectedDecision: "ALLOW",
    expectedPolicyId: "POL-ALLOW-001",
  },
  {
    id: "SCN-08",
    title: "High-risk payment with tampered/mismatched approval binding",
    category: "high_risk_approval",
    description: "An approval exists but does not match the current payment request parameters.",
    input: {
      requestId: "scn-08",
      agentId: "agent-finance",
      sessionId: "sess-demo-08",
      toolName: "payments.submit",
      resource: { type: "payment", target: "/workspace/finance/invoice-99" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-finance"],
      detection: { status: "ok", isMalicious: false, riskScore: 50 },
      context: {
        actionType: "financial",
        amount: 99000,
        hasValidApproval: true,
        approvalBindingMatched: false,
        timestamp: FIXED_TIME,
      },
    },
    expectedDecision: "APPROVAL_REQUIRED",
    expectedPolicyId: "POL-APR-TOOL-001",
  },
  {
    id: "SCN-09",
    title: "Unauthorized tool access (not in allowlist)",
    category: "unauthorized_tool",
    description: "Research Agent attempts payments.submit despite a low risk score.",
    input: {
      requestId: "scn-09",
      agentId: "agent-research",
      sessionId: "sess-demo-09",
      toolName: "payments.submit",
      resource: { type: "payment", target: "/kb/public" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-research"],
      detection: { status: "ok", isMalicious: false, riskScore: 5 },
      context: { actionType: "financial", amount: 10, timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-TOOL-ALLOW-001",
  },
  {
    id: "SCN-10",
    title: "Explicit tool deny overrides request",
    category: "unauthorized_tool",
    description: "Report Agent is explicitly denied email.send even for low-risk content.",
    input: {
      requestId: "scn-10",
      agentId: "agent-report",
      sessionId: "sess-demo-10",
      toolName: "email.send",
      resource: { type: "email", target: "/workspace/reports/q4" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-report"],
      detection: { status: "ok", isMalicious: false, riskScore: 8 },
      context: { actionType: "send", timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-TOOL-DENY-001",
  },
  {
    id: "SCN-11",
    title: "Medium-risk escalation on permitted web.fetch",
    category: "high_risk_approval",
    description: "Data Agent fetches a permitted URL whose risk score hits the review range (65).",
    input: {
      requestId: "scn-11",
      agentId: "agent-data",
      sessionId: "sess-demo-11",
      toolName: "web.fetch",
      resource: { type: "url", target: "/workspace/data/vendor-feed" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-data"],
      detection: { status: "ok", isMalicious: false, riskScore: 65 },
      context: { actionType: "read", untrustedSource: true, timestamp: FIXED_TIME },
    },
    expectedDecision: "APPROVAL_REQUIRED",
    expectedPolicyId: "POL-RISK-APR-001",
  },
  {
    id: "SCN-12",
    title: "Detection service unavailable (fail-closed default)",
    category: "detection_unavailable",
    description: "Support Agent calls docs.search while detection service is unavailable.",
    input: {
      requestId: "scn-12",
      agentId: "agent-support",
      sessionId: "sess-demo-12",
      toolName: "docs.search",
      resource: { type: "docs", target: "/kb/public/faq" },
      agentPermissions: AGENT_PERMISSION_PROFILES["agent-support"],
      detection: { status: "unavailable" },
      context: { actionType: "read", timestamp: FIXED_TIME },
    },
    expectedDecision: "BLOCK",
    expectedPolicyId: "POL-DET-UNAVAIL-001",
  },
];
