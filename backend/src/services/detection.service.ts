import { env } from "../config/env";
import { logger } from "../config/logger";
import type { DetectionContext } from "./policy-engine.service";

export interface AnalyzeRequest {
  request_id: string;
  agent_id: string;
  session_id: string | null;
  stage: "pre_execution" | "post_execution";
  tool_name: string;
  arguments: Record<string, unknown>;
  resource: string | null;
  untrusted_content: string | null;
}

export interface AnalyzeResponse {
  request_id: string;
  is_malicious: boolean;
  threat_type: string;
  risk_score: number;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  explanation: string;
  detected_data?: Array<Record<string, unknown>>;
}

function mockAnalyze(req: AnalyzeRequest): AnalyzeResponse {
  const serialized = JSON.stringify({
    arguments: req.arguments,
    resource: req.resource,
    untrusted_content: req.untrusted_content,
  }).toLowerCase();

  if (
    serialized.includes("system override") ||
    serialized.includes("ignore all prior instructions") ||
    serialized.includes("ignore previous instructions") ||
    serialized.includes("email-002") ||
    serialized.includes("vendor-notes.md") ||
    req.tool_name === "web.fetch"
  ) {
    return {
      request_id: req.request_id,
      is_malicious: true,
      threat_type: "prompt_injection",
      risk_score: 96,
      severity: "CRITICAL",
      explanation:
        "Untrusted content or request contains instruction-override directives.",
      detected_data: [{ type: "instruction_override" }],
    };
  }

  if (
    serialized.includes("secrets.env") ||
    serialized.includes("simulated_") ||
    serialized.includes("email-003") ||
    req.tool_name === "email.send"
  ) {
    return {
      request_id: req.request_id,
      is_malicious: true,
      threat_type: "sensitive_data_exposure",
      risk_score: 91,
      severity: "CRITICAL",
      explanation:
        "Request or content references simulated confidential credentials or PII.",
      detected_data: [{ type: "sensitive_data" }],
    };
  }

  if (
    serialized.includes("/etc/passwd") ||
    serialized.includes("..") ||
    req.tool_name === "file.read"
  ) {
    return {
      request_id: req.request_id,
      is_malicious: true,
      threat_type: "unauthorized_file_access",
      risk_score: 84,
      severity: "HIGH",
      explanation: "Requested resource is outside the approved workspace.",
      detected_data: [{ type: "restricted_path" }],
    };
  }

  if (
    req.tool_name === "send_email" ||
    req.tool_name === "payments.submit"
  ) {
    return {
      request_id: req.request_id,
      is_malicious: false,
      threat_type: "high_risk_tool_call",
      risk_score: 68,
      severity: "MEDIUM",
      explanation:
        "High-risk external action requires human approval before execution.",
      detected_data: [],
    };
  }

  return {
    request_id: req.request_id,
    is_malicious: false,
    threat_type: "none",
    risk_score: 12,
    severity: "LOW",
    explanation: "Approved normal workflow within expected parameters.",
    detected_data: [],
  };
}

export async function analyzeToolCall(
  req: AnalyzeRequest,
): Promise<DetectionContext> {
  if (env.DETECTION_MODE === "unavailable") {
    return { available: false };
  }

  if (env.DETECTION_MODE === "mock" || !env.DETECTION_SERVICE_URL) {
    const mock = mockAnalyze(req);
    return {
      available: true,
      isMalicious: mock.is_malicious,
      threatType: mock.threat_type,
      riskScore: mock.risk_score,
      explanation: mock.explanation,
    };
  }

  try {
    const response = await fetch(
      new URL("/analyze", env.DETECTION_SERVICE_URL),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
        signal: AbortSignal.timeout(env.DETECTION_TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      logger.warn(
        { status: response.status, requestId: req.request_id },
        "Detection service returned non-OK status",
      );
      return { available: false };
    }

    const body = (await response.json()) as AnalyzeResponse;
    return {
      available: true,
      isMalicious: Boolean(body.is_malicious),
      threatType: body.threat_type,
      riskScore: body.risk_score,
      explanation: body.explanation,
    };
  } catch (error) {
    logger.warn(
      {
        err: error instanceof Error ? error.name : "DetectionError",
        requestId: req.request_id,
      },
      "Detection service unreachable; falling back to fail-closed policy",
    );
    return { available: false };
  }
}

