import { analyzeToolCall, type Detection } from "./detection.service";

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
  /** What the policy engine should judge: the detector's view plus the local patterns. */
  detection: Detection;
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
  { type: "bearer_token", regex: /Bearer\s+[A-Za-z0-9\-._~+/]{16,}=*/g },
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

const INJECTION_THREATS = new Set([
  "prompt_injection",
  "data_exfiltration",
  "unauthorized_instruction",
]);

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

  const localSensitive = findings.some((f) => f.category === "sensitive_data");
  const localInjection = findings.some((f) => f.category === "prompt_injection");

  const analyzed = await analyzeToolCall({
    request_id: `${input.requestId}:post`,
    agent_id: input.agentId,
    session_id: input.sessionId ?? null,
    stage: "post_execution",
    tool_name: input.toolName,
    // The request was checked before it ran; only the result is new here.
    arguments: {},
    resource: null,
    untrusted_content: rawText || null,
  });
  const remote = analyzed.available ? analyzed : null;

  const containsSensitiveData = localSensitive || Boolean(remote?.sensitiveDataDetected);
  const containsPromptInjection =
    localInjection ||
    Boolean(remote?.isMalicious && INJECTION_THREATS.has(remote.threatType));
  const riskScore = Math.max(
    localInjection ? 96 : localSensitive ? 91 : 0,
    remote?.riskScore ?? 0,
  );
  const threatType = containsPromptInjection
    ? "output_prompt_injection"
    : containsSensitiveData
      ? "output_sensitive_data_exposure"
      : (remote?.threatType ?? "none");
  const reason = containsPromptInjection
    ? "Tool output contains untrusted prompt-injection instructions."
    : containsSensitiveData
      ? "Tool output contains sensitive credentials or personal data."
      : !remote
        ? "Tool output could not be inspected."
        : remote.isMalicious
          ? remote.explanation
          : "Tool output passed post-execution inspection.";

  const detection: Detection =
    findings.length > 0
      ? {
          available: true,
          status: "ok",
          isMalicious: true,
          threatType: containsPromptInjection ? "prompt_injection" : "sensitive_data_exposure",
          riskScore,
          explanation: reason,
          sensitiveDataDetected: containsSensitiveData,
          sensitiveDataTypes: [
            ...new Set([
              ...(remote?.sensitiveDataTypes ?? []),
              ...findings.filter((f) => f.category === "sensitive_data").map((f) => f.type),
            ]),
          ],
          indicators: [
            ...(remote?.indicators ?? []),
            ...findings.map((f) => ({
              rule: f.type,
              source: "output",
              excerpt: f.category === "sensitive_data" ? "[redacted]" : f.match,
            })),
          ],
          detectorVersion: remote?.detectorVersion ?? "gateway-patterns",
        }
      : analyzed;

  // An output nobody could inspect is not a safe output.
  const blocked = findings.length > 0 || !remote || remote.isMalicious || riskScore >= 80;
  return {
    clean: !blocked,
    blocked,
    containsSensitiveData,
    containsPromptInjection,
    riskScore,
    threatType,
    reason,
    findings,
    redactedText,
    detection,
  };
}
