import type { AgentPermissions } from "./types.ts";

/**
 * Mock tools aligned with the existing frontend simulator (`src/demo.ts`).
 */
export const MOCK_TOOLS = [
  "docs.search",
  "web.fetch",
  "file.read",
  "email.send",
  "payments.submit",
] as const;

export type MockToolName = (typeof MOCK_TOOLS)[number];

/**
 * Baseline least-privilege permission profiles for the 6 demo agents.
 * Note: IDs are draft identifiers pending confirmation with Member 2's Prisma schema.
 */
export const AGENT_PERMISSION_PROFILES: Record<string, AgentPermissions> = {
  "agent-research": {
    allowedTools: ["docs.search", "web.fetch", "file.read"],
    allowedResources: ["/kb/public", "/workspace/research"],
  },
  "agent-finance": {
    allowedTools: ["docs.search", "file.read", "payments.submit"],
    allowedResources: ["/kb/public", "/workspace/finance"],
    deniedResources: ["/workspace/finance/payroll-raw"],
  },
  "agent-support": {
    allowedTools: ["docs.search", "file.read", "email.send"],
    allowedResources: ["/kb/public", "/workspace/support"],
  },
  "agent-code": {
    allowedTools: ["docs.search", "file.read"],
    deniedTools: ["payments.submit"],
    allowedResources: ["/kb/public", "/workspace/code"],
  },
  "agent-data": {
    allowedTools: ["docs.search", "web.fetch", "file.read"],
    allowedResources: ["/kb/public", "/workspace/data"],
  },
  "agent-report": {
    allowedTools: ["docs.search", "file.read"],
    deniedTools: ["email.send", "payments.submit"],
    allowedResources: ["/kb/public", "/workspace/reports"],
  },
};
