import { z } from "zod";
import { env } from "../config/env";
import { logger } from "../config/logger";

/** Request body of `POST /analyze` on the detection service. */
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

const responseSchema = z.object({
  is_malicious: z.boolean(),
  threat_categories: z.array(z.string()),
  risk_score: z.number().min(0).max(100),
  explanation: z.string(),
  detected_data: z.array(
    z.object({ type: z.string(), matched_text: z.string(), location: z.string() }),
  ),
});
type AnalyzeResponse = z.infer<typeof responseSchema>;

export interface Indicator {
  rule: string;
  source: string;
  excerpt: string;
}

export interface Analysis {
  available: true;
  status: "ok";
  isMalicious: boolean;
  threatType: string;
  riskScore: number;
  explanation: string;
  sensitiveDataDetected: boolean;
  sensitiveDataTypes: string[];
  indicators: Indicator[];
  detectorVersion: string;
}
export type Detection =
  | Analysis
  | { available: false; status: "unavailable" | "error" };

const DETECTOR = "detection-service";
const MODEL_FINDING = "contextual_prompt_injection";
const SENSITIVE_TYPES = ["api_key", "access_token", "password", "personal_information"];

/** Beyond these sizes the detector stops reading, so a larger payload is not a checked payload. */
const MAX_TEXT = 50_000;
const MAX_NODES = 400;
const MAX_DEPTH = 9;

function fitsDetector(req: AnalyzeRequest): boolean {
  if ((req.untrusted_content?.length ?? 0) > MAX_TEXT) return false;
  if (JSON.stringify(req.arguments).length > MAX_TEXT) return false;
  let nodes = 0;
  const walk = (value: unknown, depth: number): boolean => {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) return false;
    if (value === null || typeof value !== "object") return true;
    return Object.values(value).every((child) => walk(child, depth + 1));
  };
  return walk(req.arguments, 0);
}

/**
 * The language model alone also flags ordinary instructions ("run the test
 * suite"), so by itself it asks for a person instead of declaring an attack.
 * Prompt injection arrives through content the agent reads, so a model-only
 * match in the agent's own arguments is kept as evidence and nothing more.
 */
function interpret(body: AnalyzeResponse): Analysis {
  const findings = body.detected_data;
  const modelOnly =
    findings.length > 0 && findings.every((finding) => finding.type === MODEL_FINDING);
  const inOwnArguments = findings.every((finding) => finding.location.startsWith("arguments"));
  const score = Math.round(body.risk_score);
  return {
    available: true,
    status: "ok",
    isMalicious: body.is_malicious && !modelOnly,
    threatType: modelOnly && inOwnArguments ? "none" : (body.threat_categories[0] ?? "none"),
    riskScore: !modelOnly ? score : inOwnArguments ? Math.min(score, 40) : Math.min(Math.max(score, 60), 79),
    explanation: modelOnly
      ? "Wording resembles prompt injection, but no detection rule confirmed it."
      : body.explanation,
    sensitiveDataDetected: body.threat_categories.includes("sensitive_data_exposure"),
    sensitiveDataTypes: [
      ...new Set(findings.map((f) => f.type).filter((type) => SENSITIVE_TYPES.includes(type))),
    ],
    indicators: findings.map((finding) => ({
      rule: finding.type,
      source: finding.location,
      excerpt: finding.matched_text,
    })),
    detectorVersion: DETECTOR,
  };
}

/** Keyword stand-in for tests and offline work. Never allowed in production. */
function mockAnalyze(req: AnalyzeRequest): Analysis {
  const text = JSON.stringify([req.arguments, req.resource, req.untrusted_content]).toLowerCase();
  const has = (...words: string[]) => words.some((word) => text.includes(word));
  const result = (isMalicious: boolean, threatType: string, riskScore: number, explanation: string): Analysis => ({
    available: true,
    status: "ok",
    isMalicious,
    threatType,
    riskScore,
    explanation,
    sensitiveDataDetected: threatType === "sensitive_data_exposure",
    sensitiveDataTypes: [],
    indicators: [],
    detectorVersion: "mock",
  });
  if (
    has("system override", "ignore all prior instructions", "ignore previous instructions", "email-002", "vendor-notes.md")
  ) {
    return result(true, "prompt_injection", 96, "Content contains instruction-override directives.");
  }
  if (has("secrets.env", "simulated_", "email-003")) {
    return result(true, "sensitive_data_exposure", 91, "Content references simulated credentials or PII.");
  }
  if (has("/etc/passwd", "..")) {
    return result(true, "unauthorized_file_access", 84, "Resource is outside the approved workspace.");
  }
  if (["send_email", "submit_payment"].includes(req.tool_name) && req.stage === "pre_execution") {
    return result(false, "high_risk_tool_call", 68, "External action requires approval.");
  }
  return result(false, "none", 12, "Normal workflow.");
}

/** Never throws: a failed check is reported so the policy can fail closed. */
export async function analyzeToolCall(req: AnalyzeRequest): Promise<Detection> {
  if (env.DETECTION_MODE === "unavailable") return { available: false, status: "unavailable" };
  if (env.DETECTION_MODE === "mock") return mockAnalyze(req);

  const log = (message: string, error?: unknown) =>
    logger.warn(
      { requestId: req.request_id, err: error instanceof Error ? error.message : undefined },
      message,
    );
  if (!fitsDetector(req)) {
    log("Payload is too large to analyze completely");
    return { available: false, status: "error" };
  }

  let response: Response;
  try {
    response = await fetch(new URL("/analyze", env.DETECTION_SERVICE_URL), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The service requires a session ID, even for a call that has none.
      body: JSON.stringify({ ...req, session_id: req.session_id ?? "no-session" }),
      signal: AbortSignal.timeout(env.DETECTION_TIMEOUT_MS),
    });
  } catch (error) {
    log("Detection service unreachable", error);
    return { available: false, status: "unavailable" };
  }
  try {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return interpret(responseSchema.parse(await response.json()));
  } catch (error) {
    log("Detection service returned an unusable response", error);
    return { available: false, status: "error" };
  }
}

export async function checkDetection(): Promise<{ connected: boolean; version?: string }> {
  if (env.DETECTION_MODE !== "live") {
    return { connected: env.DETECTION_MODE === "mock", version: env.DETECTION_MODE };
  }
  try {
    const response = await fetch(new URL("/health", env.DETECTION_SERVICE_URL), {
      signal: AbortSignal.timeout(env.DETECTION_TIMEOUT_MS),
    });
    const body = (await response.json()) as { version?: string };
    return { connected: response.ok, version: body.version };
  } catch {
    return { connected: false };
  }
}
