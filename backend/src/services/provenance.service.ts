import { prisma } from "../config/database";
import { env } from "../config/env";
import type { OutputFinding } from "./output-inspection.service";

export interface ProvenanceState {
  key: string;
  taintedBySensitiveData: boolean;
  taintedByUntrustedContent: boolean;
  sensitiveLabels: string[];
  sources: string[];
  updatedAt: string;
}

export interface DataFlowCheckResult {
  violated: boolean;
  threatType?: string;
  riskScore?: number;
  reason?: string;
  destination?: string;
}

const EGRESS_TOOLS = new Set([
  "send_email",
  "email.send",
  "fetch_url",
  "web.fetch",
  "http.post",
  "submit_payment",
  "payments.submit",
]);

const provenanceStore = new Map<string, ProvenanceState>();

function getProvenanceKey(agentId: string, sessionId?: string): string {
  return sessionId ? `session:${sessionId}` : `agent:${agentId}`;
}

export function getProvenance(
  agentId: string,
  sessionId?: string,
): ProvenanceState | null {
  return provenanceStore.get(getProvenanceKey(agentId, sessionId)) ?? null;
}

export function recordProvenance(input: {
  agentId: string;
  sessionId?: string;
  sourceTool: string;
  resource?: string;
  containsSensitiveData: boolean;
  containsPromptInjection: boolean;
  findings: OutputFinding[];
}): ProvenanceState {
  const key = getProvenanceKey(input.agentId, input.sessionId);
  const existing = provenanceStore.get(key) ?? {
    key,
    taintedBySensitiveData: false,
    taintedByUntrustedContent: false,
    sensitiveLabels: [],
    sources: [],
    updatedAt: new Date().toISOString(),
  };

  const labels = new Set(existing.sensitiveLabels);
  for (const finding of input.findings) {
    if (finding.category === "sensitive_data") {
      labels.add(finding.type);
    }
  }

  const sources = new Set(existing.sources);
  sources.add(
    input.resource ? `${input.sourceTool}:${input.resource}` : input.sourceTool,
  );

  const next: ProvenanceState = {
    key,
    taintedBySensitiveData:
      existing.taintedBySensitiveData || input.containsSensitiveData,
    taintedByUntrustedContent:
      existing.taintedByUntrustedContent || input.containsPromptInjection,
    sensitiveLabels: [...labels],
    sources: [...sources],
    updatedAt: new Date().toISOString(),
  };

  provenanceStore.set(key, next);
  return next;
}

/** Reloads a session's history after a restart, so restarting cannot launder it. */
export async function loadProvenance(agentId: string, sessionId: string): Promise<void> {
  const key = getProvenanceKey(agentId, sessionId);
  if (provenanceStore.has(key)) return;
  const session = await prisma.agentSession.findUnique({ where: { id: sessionId } });
  const saved = (session?.metadata as { provenance?: ProvenanceState } | null)?.provenance;
  if (saved && !provenanceStore.has(key)) provenanceStore.set(key, saved);
}

export async function saveProvenance(sessionId: string, state: ProvenanceState): Promise<void> {
  // Merged in the database, so other session metadata is kept.
  const patch = JSON.stringify({ provenance: state } satisfies Record<string, ProvenanceState>);
  await prisma.$executeRaw`UPDATE "AgentSession" SET "metadata" = (CASE WHEN jsonb_typeof("metadata") = 'object' THEN "metadata" ELSE '{}'::jsonb END) || ${patch}::jsonb WHERE "id" = ${sessionId}`;
}

function getAllowedDomains(): string[] {
  return env.ALLOWED_EGRESS_DOMAINS.split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

function extractDestination(
  args: Record<string, unknown>,
  resource?: string,
): string | undefined {
  for (const candidate of [args.to, args.url, args.destination, resource]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return undefined;
}

function isExternalDestination(destination: string): boolean {
  const allowedDomains = getAllowedDomains();
  const lower = destination.toLowerCase();

  if (lower.includes("@")) {
    const domain = lower.split("@").pop() ?? "";
    return !allowedDomains.includes(domain);
  }

  if (lower.startsWith("http://") || lower.startsWith("https://")) {
    try {
      const host = new URL(lower).hostname;
      return !allowedDomains.includes(host);
    } catch {
      return true;
    }
  }

  return true;
}

export function checkDataFlowRestriction(input: {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
  resource?: string;
}): DataFlowCheckResult {
  if (!EGRESS_TOOLS.has(input.toolName)) {
    return { violated: false };
  }

  const provenance = getProvenance(input.agentId, input.sessionId);
  if (!provenance) {
    return { violated: false };
  }

  const destination = extractDestination(input.arguments, input.resource);
  const externalDest = destination ? isExternalDestination(destination) : true;

  if (provenance.taintedBySensitiveData && externalDest) {
    return {
      violated: true,
      threatType: "data_exfiltration",
      riskScore: 95,
      destination,
      reason: `Blocked potential exfiltration: session previously accessed sensitive data (${provenance.sensitiveLabels.join(", ") || "secret"}) and attempted external egress via ${input.toolName}.`,
    };
  }

  if (provenance.taintedByUntrustedContent && externalDest) {
    return {
      violated: true,
      threatType: "indirect_prompt_injection_exfiltration",
      riskScore: 92,
      destination,
      reason: `Blocked egress via ${input.toolName}: session was exposed to untrusted prompt-injection content.`,
    };
  }

  return { violated: false };
}

export function clearProvenanceForTest(): void {
  provenanceStore.clear();
}

