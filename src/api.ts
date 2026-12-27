import type { Entry } from "./demo";

/** Set at build time. Without it the console runs on local fixtures. */
export const API_URL: string | undefined = import.meta.env.VITE_API_URL;

export interface ApiEvent {
  id: string;
  eventNumber: number;
  eventType: string;
  toolName: string;
  summary: string;
  severity: string;
  riskScore: number;
  decision: string;
  reviewThreshold: number;
  reviewerNote?: string;
  occurredAt: string;
  agent?: { name: string };
  toolCall?: {
    status: string;
    resource?: string | null;
    arguments?: unknown;
    executionResult?: {
      outputWithheld?: boolean;
      content?: unknown;
      outputInspection?: { explanation?: string; indicators?: Indicator[] };
    } | null;
    threatAnalysis?: {
      source: string;
      explanation: string;
      detectedData?: { indicators?: Indicator[] } | null;
    } | null;
  } | null;
  approval?: ApiApproval | null;
}
export interface Indicator {
  rule: string;
  source: string;
  excerpt: string;
}
export interface ApiEventDetail extends ApiEvent {
  policy?: { name: string; reviewThreshold: number; blockThreshold: number };
  policyCategory?: string | null;
  matchedRule?: string | null;
  auditLogs: ApiAudit[];
}
export interface ApiApproval {
  id: string;
  status: string;
  expiresAt: string;
  usedAt: string | null;
  agent?: { name: string };
  event?: ApiEvent;
}
export interface ApiAudit {
  id: string;
  action: string;
  actor: string;
  decision: string | null;
  reason: string;
  createdAt: string;
  agent?: { name: string } | null;
  event?: { id: string; eventNumber: number } | null;
}
export interface ApiAgent {
  id: string;
  name: string;
  status: string;
  environment: string;
  lastSeenAt: string | null;
  allowedTools: string[];
  deniedTools: string[];
  allowedResources: string[];
  events: ApiEvent[];
}
export interface ApiPolicy {
  id: string;
  name: string;
  reviewThreshold: number;
  blockThreshold: number;
  isActive: boolean;
  agentId: string | null;
  toolName: string | null;
  agent?: { name: string } | null;
}
export interface ApiDashboard {
  metrics: {
    activeAgents: number;
    toolCalls: number;
    threatsDetected: number;
    actionsBlocked: number;
    pendingApprovals: number;
    sampleEvents: number;
  };
  severityTimeline: ({ start: string } & Record<string, number | string>)[];
  recentActivity: ApiEvent[];
}
export interface ApiScenario {
  id: string;
  title: string;
  description: string;
  toolName: string;
  attack: boolean;
  expectedDecision: string;
}
export interface ApiRun {
  scenarioId: string;
  title: string;
  attack: boolean;
  expectedDecision: string;
  decision: string;
  passed: boolean;
  latencyMs: number;
  eventId: string;
}
export interface ApiHealth {
  gateway: { connected: boolean };
  database: { connected: boolean };
  detection: { connected: boolean };
  tools: { connected: boolean };
  detectionFallback: string;
}

const KEY = "agenttrap-console-key";
/** Kept for this browser tab only. */
export const signIn = (key: string) => sessionStorage.setItem(KEY, key);
export const signOut = () => sessionStorage.removeItem(KEY);
export const signedIn = () => sessionStorage.getItem(KEY) !== null;
export class SignInRequired extends Error {}

let clerkToken: (() => Promise<string | null>) | null = null;
/** With Clerk, each request carries a fresh short-lived token instead of a key. */
export const setTokenSource = (source: () => Promise<string | null>) => {
  clerkToken = source;
};

export async function call<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<{ data: T; total: number }> {
  const key = clerkToken ? await clerkToken() : sessionStorage.getItem(KEY);
  const response = await fetch(API_URL + path, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
  if (response.status === 401 || response.status === 403) {
    const denied = await response
      .clone()
      .json()
      .catch(() => null);
    if (denied?.error?.code === "NO_ACCESS")
      throw new SignInRequired(denied.message);
    if (denied?.error?.code === "UNAUTHORIZED") {
      throw new SignInRequired(
        !key
          ? "Sign in to continue."
          : clerkToken
            ? "Your sign-in was not accepted. Sign out and try again."
            : "That key was not accepted.",
      );
    }
  }
  const body = await response.json().catch(() => null);
  if (!body?.success) {
    throw new Error(
      body?.message ?? "The gateway API did not respond. Is it running?",
    );
  }
  return { data: body.data, total: body.meta?.total ?? 0 };
}

export const title = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase();

function execution(event: ApiEvent) {
  const status = event.toolCall?.status;
  if (event.toolCall?.executionResult?.outputWithheld)
    return "Ran, output withheld";
  if (status === "EXECUTED") return "Ran";
  if (status === "FAILED") return "Tool returned an error";
  if (status === "PENDING") return "Waiting, not run";
  return "Not run";
}

export function toEntry(event: ApiEvent, approval = event.approval): Entry {
  return {
    id: event.eventNumber,
    key: event.id,
    time: Date.parse(event.occurredAt),
    type: event.eventType as Entry["type"],
    tool: event.toolName as Entry["tool"],
    summary: event.summary as Entry["summary"],
    risk: event.riskScore as Entry["risk"],
    agent: event.agent?.name ?? "",
    severity: title(event.severity),
    decision: title(event.decision),
    threshold: event.reviewThreshold,
    note: event.reviewerNote ?? "",
    execution: execution(event),
    sample: event.toolCall?.threatAnalysis?.source === "seed-fixture",
    approval: approval
      ? {
          id: approval.id,
          status: approval.status,
          expiresAt: Date.parse(approval.expiresAt),
          used: approval.usedAt !== null,
        }
      : undefined,
  };
}
