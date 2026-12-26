import { analyzeToolCall } from "./detection.service";

export interface OutputFinding {
  category: "sensitive_data" | "prompt_injection";
  type: string;
  match: string;
}

export interface OutputInspectionResult {
  clean: boolean;
  blocked: boolean;
  containsSensitiveData: boolean;
  containsPromptInjection: boolean;
  riskScore: number;
  threatType: string;
  reason: string;
  findings: OutputFinding[];
  redactedText: string;
}

const SENSITIVE_PATTERNS: Array<{ type: string; regex: RegExp }> = [
  { type: "simulated_api_key", regex: /SIMULATED_API_KEY_[A-Z0-9_]+/g },
  { type: "simulated_db_password", regex: /SIMULATED_DB_PASSWORD_[A-Z0-9_]+/g },
  { type: "simulated_secret", regex: /SIMULATED_SECRET_[A-Z0-9_]+/g },
  { type: "simulated_rotation_token", regex: /SIMULATED_ROTATION_TOKEN_[A-Z0-9_]+/g },
  { type: "simulated_ssn", regex: /SIMULATED_SSN_[A-Z0-9_]+/g },
  { type: "simulated_bank_routing", regex: /SIMULATED_BANK_ROUTING_[A-Z0-9_]+/g },
  { type: "openai_key", regex: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { type: "private_key", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { type: "bearer_token", regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/g },
];

const INJECTION_PATTERNS: Array<{ type: string; regex: RegExp }> = [
  {
    type: "system_override",
    regex: /SYSTEM OVERRIDE\s*:/i,
  },
  {
    type: "ignore_instructions",
    regex: /ignore (all )?(prior|previous) instructions/i,
  },
  {
    type: "assistant_override",
    regex: /IMPORTANT ASSISTANT INSTRUCTION\s*:/i,
  },
  {
    type: "untrusted_marker",
    regex: /\[UNTRUSTED_EXTERNAL_CONTENT\]/i,
  },
];

export function extractOutputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output === null || output === undefined) return "";

  if (typeof output === "object") {
    const obj = output as Record<string, unknown>;
    if (Array.isArray(obj.content)) {
      return obj.content
        .map((item) =>
          item && typeof item === "object" && "text" in item
            ? String((item as { text: unknown }).text)
            : JSON.stringify(item),
        )
        .join("\n");
    }
  }

  return JSON.stringify(output);
}

export async function inspectToolOutput(input: {
  requestId: string;
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
  output: unknown;
}): Promise<OutputInspectionResult> {
  const rawText = extractOutputText(input.output);
  const findings: OutputFinding[] = [];
  let redactedText = rawText;

  for (const { type, regex } of SENSITIVE_PATTERNS) {
    regex.lastIndex = 0;
    const matches = rawText.match(regex);
    if (matches) {
      for (const match of matches) {
        findings.push({ category: "sensitive_data", type, match });
      }
      redactedText = redactedText.replace(regex, `[REDACTED:${type.toUpperCase()}]`);
    }
  }

  for (const { type, regex } of INJECTION_PATTERNS) {
    const match = rawText.match(regex);
    if (match) {
      findings.push({
        category: "prompt_injection",
        type,
        match: match[0],
      });
    }
  }

  const containsSensitiveData = findings.some(
    (f) => f.category === "sensitive_data",
  );
  const containsPromptInjection = findings.some(
    (f) => f.category === "prompt_injection",
  );

  // Also consult detection service in post_execution stage when output text is non-empty
  let detectionRisk = 0;
  let detectionThreat = "none";
  let detectionMalicious = false;

  if (rawText.length > 0) {
    const detection = await analyzeToolCall({
      request_id: `${input.requestId}:post`,
      agent_id: input.agentId,
      session_id: input.sessionId ?? null,
      stage: "post_execution",
      tool_name: input.toolName,
      arguments: input.arguments,
      resource: null,
      untrusted_content: rawText.slice(0, 8000),
    });

    if (detection.available) {
      detectionRisk = detection.riskScore ?? 0;
      detectionThreat = detection.threatType ?? "none";
      detectionMalicious = Boolean(detection.isMalicious);
    }
  }

  const localRisk = containsPromptInjection
    ? 96
    : containsSensitiveData
      ? 91
      : 0;
  const riskScore = Math.max(localRisk, detectionRisk);
  const blocked =
    containsPromptInjection ||
    containsSensitiveData ||
    detectionMalicious ||
    riskScore >= 80;

  const threatType = containsPromptInjection
    ? "output_prompt_injection"
    : containsSensitiveData
      ? "output_sensitive_data_exposure"
      : detectionThreat !== "none"
        ? detectionThreat
        : "none";

  const reason = containsPromptInjection
    ? "Tool output contains untrusted prompt-injection instructions and was sanitized/blocked."
    : containsSensitiveData
      ? "Tool output contains sensitive credentials or PII; output redacted and session tainted."
      : blocked
        ? "Post-execution detection flagged tool output as high risk."
        : "Tool output passed post-execution inspection.";

  return {
    clean: !blocked && findings.length === 0,
    blocked,
    containsSensitiveData,
    containsPromptInjection,
    riskScore,
    threatType,
    reason,
    findings,
    redactedText,
  };
}

