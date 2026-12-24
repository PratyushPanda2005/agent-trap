import { createHash } from "node:crypto";

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export interface RequestBindingPayload {
  agentId: string;
  toolName: string;
  arguments?: Record<string, unknown>;
  resource?: string | null;
}

export function computeRequestHash(payload: RequestBindingPayload): string {
  const canonical = JSON.stringify(
    canonicalize({
      agentId: payload.agentId,
      toolName: payload.toolName,
      arguments: payload.arguments ?? {},
      resource: payload.resource ?? null,
    }),
  );
  return createHash("sha256").update(canonical).digest("hex");
}

