import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database";

export async function findPolicies(filter?: { isActive?: boolean }) {
  return prisma.policy.findMany({
    where: filter?.isActive !== undefined ? { isActive: filter.isActive } : {},
    orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
    include: {
      agent: { select: { id: true, name: true, slug: true } },
    },
  });
}

export async function findPolicyById(id: string) {
  return prisma.policy.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, name: true, slug: true } },
    },
  });
}

/** Picks the most specific active policy: agent and tool, agent, tool, then global. */
export async function findEffectivePolicy(agentId: string, toolName: string) {
  const policies = await prisma.policy.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ agentId }, { agentId: null }] },
        { OR: [{ toolName }, { toolName: null }] },
      ],
    },
    orderBy: { updatedAt: "desc" },
  });
  const specificity = (policy: (typeof policies)[number]) =>
    (policy.agentId ? 2 : 0) + (policy.toolName ? 1 : 0);
  return policies.sort((a, b) => specificity(b) - specificity(a))[0] ?? null;
}

export async function findActiveDefaultPolicy() {
  return prisma.policy.findFirst({
    where: { isActive: true, agentId: null, toolName: null },
    orderBy: { updatedAt: "desc" },
  });
}

export async function createPolicy(data: Prisma.PolicyCreateInput) {
  return prisma.policy.create({
    data,
    include: {
      agent: { select: { id: true, name: true, slug: true } },
    },
  });
}

export async function updatePolicy(id: string, data: Prisma.PolicyUpdateInput) {
  return prisma.policy.update({
    where: { id },
    data,
    include: {
      agent: { select: { id: true, name: true, slug: true } },
    },
  });
}

export async function deletePolicy(id: string) {
  return prisma.policy.delete({ where: { id } });
}

