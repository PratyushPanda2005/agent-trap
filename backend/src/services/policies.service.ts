import type { Prisma } from "@prisma/client";
import { AppError } from "../middleware/error.middleware";
import { recordAdminAction } from "../repositories/audit.repository";
import * as policiesRepo from "../repositories/policies.repository";

export async function listPolicies(filter?: { isActive?: boolean }) {
  return policiesRepo.findPolicies(filter);
}

export async function getPolicy(id: string) {
  const policy = await policiesRepo.findPolicyById(id);
  if (!policy) {
    throw new AppError("Policy not found", 404, "NOT_FOUND");
  }
  return policy;
}

export async function createPolicy(input: {
  name: string;
  description?: string;
  reviewThreshold: number;
  blockThreshold: number;
  agentId?: string | null;
  toolName?: string | null;
  isActive: boolean;
  rules?: Record<string, unknown>;
}) {
  const policy = await policiesRepo.createPolicy({
    name: input.name,
    description: input.description ?? "",
    reviewThreshold: input.reviewThreshold,
    blockThreshold: input.blockThreshold,
    toolName: input.toolName ?? null,
    isActive: input.isActive,
    rules: input.rules as Prisma.InputJsonValue | undefined,
    ...(input.agentId ? { agent: { connect: { id: input.agentId } } } : {}),
  });
  await recordAdminAction("POLICY_CREATED", `Created "${policy.name}"`, { ...input } as Prisma.InputJsonObject);
  return policy;
}

export async function updatePolicy(
  id: string,
  input: {
    name?: string;
    description?: string;
    reviewThreshold?: number;
    blockThreshold?: number;
    agentId?: string | null;
    toolName?: string | null;
    isActive?: boolean;
    rules?: Record<string, unknown>;
  },
) {
  const existing = await policiesRepo.findPolicyById(id);
  if (!existing) {
    throw new AppError("Policy not found", 404, "NOT_FOUND");
  }

  const nextReview = input.reviewThreshold ?? existing.reviewThreshold;
  const nextBlock = input.blockThreshold ?? existing.blockThreshold;
  if (nextReview >= nextBlock) {
    throw new AppError(
      "reviewThreshold must be less than blockThreshold",
      400,
      "INVALID_THRESHOLDS",
    );
  }

  const policy = await policiesRepo.updatePolicy(id, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.reviewThreshold !== undefined
      ? { reviewThreshold: input.reviewThreshold }
      : {}),
    ...(input.blockThreshold !== undefined
      ? { blockThreshold: input.blockThreshold }
      : {}),
    ...(input.toolName !== undefined ? { toolName: input.toolName } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.rules !== undefined
      ? { rules: input.rules as Prisma.InputJsonValue }
      : {}),
    ...(input.agentId === null
      ? { agent: { disconnect: true } }
      : input.agentId !== undefined
        ? { agent: { connect: { id: input.agentId } } }
        : {}),
  });
  await recordAdminAction("POLICY_UPDATED", `Updated "${policy.name}"`, {
    before: {
      reviewThreshold: existing.reviewThreshold,
      blockThreshold: existing.blockThreshold,
      isActive: existing.isActive,
    },
    changes: { ...input } as Prisma.InputJsonObject,
  });
  return policy;
}

export async function deletePolicy(id: string) {
  const policy = await policiesRepo.deletePolicy(id);
  await recordAdminAction("POLICY_DELETED", `Deleted "${policy.name}"`, { policyId: id });
  return policy;
}

