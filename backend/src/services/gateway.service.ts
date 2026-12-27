import type { PolicyEvaluationResult, ResourceContext } from "@agenttrap/policy";
import { randomUUID } from "node:crypto";
import type { Agent, Policy, PolicyDecision, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { AppError } from "../middleware/error.middleware";
import * as policiesRepo from "../repositories/policies.repository";
import { currentActor } from "../utils/actor";
import { redact } from "../utils/redact";
import { computeRequestHash } from "../utils/request-hash";
import { analyzeToolCall, type Detection } from "./detection.service";
import { deriveSeverity } from "./events.service";
import { callDownstreamTool } from "./mcp-client.service";
import { inspectToolOutput } from "./output-inspection.service";
import { evaluatePolicy, type GatewayEvaluationInput } from "./policy-engine.service";
import {
  checkDataFlowRestriction,
  loadProvenance,
  recordProvenance,
  saveProvenance,
} from "./provenance.service";
import { findTool, type ToolDefinition } from "./tool-registry";

const json = (value: unknown) => value as Prisma.InputJsonValue;

const EVENT_TYPES: Record<string, string> = {
  prompt_injection: "Prompt injection",
  unauthorized_file_access: "Unauthorized file access",
  sensitive_data_exposure: "Sensitive data exposure",
  high_risk_tool_call: "High-risk tool call",
  data_exfiltration: "Data exfiltration",
  unauthorized_instruction: "Unauthorized instruction",
  tool_misuse: "Tool misuse",
};

/** A denied permission is a threat signal even when the content looks harmless. */
const RISK_FLOOR: Record<string, number> = {
  "POL-AGENT-001": 85,
  "POL-INPUT-001": 80,
  "POL-TOOL-DENY-001": 90,
  "POL-TOOL-ALLOW-001": 85,
  "POL-RES-DENY-001": 85,
  "POL-RES-ALLOW-001": 84,
  "POL-DET-UNAVAIL-001": 80,
  "POL-FLOW-001": 95,
};

function describeEvent(evaluation: PolicyEvaluationResult, detection: Detection): string {
  if (evaluation.policyId === "POL-AGENT-001") return "Inactive agent call";
  if (evaluation.policyCategory === "TOOL_PERMISSION") return "Unauthorized tool use";
  if (evaluation.policyId === "POL-DET-UNAVAIL-001") return "Detection unavailable";
  if (evaluation.policyId === "POL-FLOW-001") return "Data exfiltration";
  const threat = detection.status === "ok" ? EVENT_TYPES[detection.threatType] : undefined;
  if (threat) return threat;
  if (evaluation.policyCategory === "RESOURCE_RESTRICTION") return "Unauthorized resource access";
  return evaluation.decision === "ALLOW" ? "Normal workflow" : "Policy violation";
}

function assess(evaluation: PolicyEvaluationResult, detection: Detection) {
  const detected = detection.status === "ok" ? detection.riskScore : 0;
  const riskScore = Math.max(detected, RISK_FLOOR[evaluation.policyId] ?? 0);
  return {
    riskScore,
    severity: deriveSeverity(riskScore),
    eventType: describeEvent(evaluation, detection),
  };
}

const auditFields = (evaluation: PolicyEvaluationResult) => ({
  reason: redact(evaluation.reason),
  policyId: evaluation.policyId,
  policyCategory: evaluation.policyCategory,
  matchedRule: evaluation.matchedRule,
  evaluatedAt: new Date(evaluation.evaluatedAt),
});

async function resolveSession(agentId: string, sessionId?: string): Promise<string> {
  if (sessionId) {
    const session = await prisma.agentSession.findFirst({
      where: { id: sessionId, agentId, status: "ACTIVE" },
    });
    if (!session) {
      throw new AppError("Active session not found for this agent", 409, "SESSION_NOT_ACTIVE");
    }
    return session.id;
  }
  const active = await prisma.agentSession.findMany({
    where: { agentId, status: "ACTIVE" },
    orderBy: { startedAt: "desc" },
  });
  const open = active.find(
    (session) => !(session.metadata as { simulator?: boolean } | null)?.simulator,
  );
  return (open ?? (await prisma.agentSession.create({ data: { agentId } }))).id;
}

/** Policy first, then where this session's data came from. Approval cannot lift either block. */
async function authorize(
  input: GatewayEvaluationInput & { agent: Agent; args: Record<string, unknown> },
): Promise<PolicyEvaluationResult> {
  const evaluation = evaluatePolicy(input);
  if (evaluation.decision === "BLOCK") return evaluation;
  await loadProvenance(input.agent.id, input.sessionId);
  const flow = checkDataFlowRestriction({
    agentId: input.agent.id,
    sessionId: input.sessionId,
    toolName: input.toolName,
    arguments: input.args,
    resource: input.resource.target,
  });
  if (!flow.violated) return evaluation;
  return {
    ...evaluation,
    decision: "BLOCK",
    approvalRequired: false,
    reason: flow.reason ?? "This session handled data that must not leave.",
    policyId: "POL-FLOW-001",
    policyCategory: "SENSITIVE_DATA",
    matchedRule: "tainted_session_egress",
  };
}

interface ExecutionContext {
  agent: Agent;
  policy: Policy | null;
  sessionId: string;
  tool: ToolDefinition;
  args: Record<string, unknown>;
  resource: ResourceContext;
  toolCallId: string;
  eventId: string;
  eventRisk: number;
  decision: PolicyDecision;
  approved: boolean;
  actor: string;
}

/**
 * Runs an authorized call, then inspects what came back before the agent sees
 * it. The call was already recorded, so a crash here cannot hide it.
 */
async function executeAndInspect(ctx: ExecutionContext) {
  let result: Awaited<ReturnType<typeof callDownstreamTool>>;
  try {
    result = await callDownstreamTool(ctx.tool.downstream, ctx.args);
  } catch (error) {
    logger.error({ err: error, toolCallId: ctx.toolCallId }, "Downstream tool call failed");
    result = {
      executed: false,
      mode: "unavailable",
      toolName: ctx.tool.downstream,
      durationMs: 0,
      isError: true,
      content: [{ type: "text", text: "The tool server could not complete this call." }],
    };
  }

  const inspection = await inspectToolOutput({
    requestId: ctx.toolCallId,
    agentId: ctx.agent.slug,
    sessionId: ctx.sessionId,
    toolName: ctx.tool.downstream,
    arguments: ctx.args,
    output: result,
  });
  const { detection } = inspection;
  if (inspection.containsSensitiveData || inspection.containsPromptInjection) {
    const state = recordProvenance({
      agentId: ctx.agent.id,
      sessionId: ctx.sessionId,
      sourceTool: ctx.tool.name,
      resource: ctx.resource.target,
      containsSensitiveData: inspection.containsSensitiveData,
      containsPromptInjection: inspection.containsPromptInjection,
      findings: inspection.findings,
    });
    await saveProvenance(ctx.sessionId, state);
  }
  const judged = evaluatePolicy({
    agent: ctx.agent,
    sessionId: ctx.sessionId,
    toolName: ctx.tool.name,
    // The result travels to the agent, not outward.
    actionType: "read",
    resource: { type: ctx.resource.type, target: ctx.resource.target },
    detection,
    policy: ctx.policy,
    approved: ctx.approved,
  });
  // Nobody reviews results, so one that would need review is withheld.
  const evaluation: PolicyEvaluationResult =
    judged.decision === "APPROVAL_REQUIRED"
      ? {
          ...judged,
          reason: detection.available
            ? `The result looks suspicious. ${detection.explanation}`
            : "The result could not be inspected.",
        }
      : judged;
  const withheld = evaluation.decision !== "ALLOW";
  const status = result.isError ? ("FAILED" as const) : ("EXECUTED" as const);
  const { riskScore, severity, eventType } = assess(evaluation, detection);
  const finalRisk = Math.max(riskScore, ctx.eventRisk);
  const decision: PolicyDecision = withheld ? "BLOCKED" : ctx.decision;

  await prisma.$transaction([
    prisma.toolCall.update({
      where: { id: ctx.toolCallId },
      data: {
        status,
        durationMs: result.durationMs,
        executionResult: json({
          mode: result.mode,
          isError: result.isError,
          outputWithheld: withheld,
          content: withheld ? null : redact(result.content),
          outputInspection: detection,
        }),
      },
    }),
    ...(withheld
      ? [
          prisma.securityEvent.update({
            where: { id: ctx.eventId },
            data: {
              decision,
              eventType,
              riskScore: finalRisk,
              severity: riskScore > ctx.eventRisk ? severity : deriveSeverity(ctx.eventRisk),
              summary: `Tool ran, but its output was withheld. ${redact(evaluation.reason)}`,
              policyCategory: evaluation.policyCategory,
              matchedRule: evaluation.matchedRule,
            },
          }),
        ]
      : []),
    prisma.auditLog.create({
      data: {
        eventId: ctx.eventId,
        agentId: ctx.agent.id,
        action: withheld ? "GATEWAY_OUTPUT_WITHHELD" : `GATEWAY_${status}`,
        actor: ctx.actor,
        decision,
        riskScore: finalRisk,
        ...auditFields(evaluation),
        ...(result.isError && !withheld ? { reason: "The tool returned an error." } : {}),
        details: { toolName: ctx.tool.name, status, durationMs: result.durationMs },
      },
    }),
  ]);

  return {
    executed: !result.isError,
    outputWithheld: withheld,
    output: withheld ? null : result.content,
    evaluation,
  };
}

export async function interceptToolCall(input: {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
  untrustedContent?: string;
}) {
  const agent = await prisma.agent.findFirst({
    where: { OR: [{ id: input.agentId }, { slug: input.agentId }] },
  });
  if (!agent) throw new AppError("Agent not found", 404, "NOT_FOUND");
  const tool = findTool(input.toolName);
  if (!tool) {
    throw new AppError(`Tool "${input.toolName}" is not registered`, 400, "UNKNOWN_TOOL");
  }

  const args = input.arguments;
  const resource = tool.resource(args);
  const requestId = randomUUID();
  const [sessionId, policy] = await Promise.all([
    resolveSession(agent.id, input.sessionId),
    policiesRepo.findEffectivePolicy(agent.id, tool.name),
  ]);
  const detection = await analyzeToolCall({
    request_id: requestId,
    agent_id: agent.slug,
    session_id: sessionId,
    stage: "pre_execution",
    tool_name: tool.downstream,
    arguments: args,
    resource: resource.target ?? null,
    untrusted_content: input.untrustedContent ?? null,
  });
  const evaluation = await authorize({
    agent,
    args,
    sessionId,
    toolName: tool.name,
    actionType: tool.actionType,
    resource,
    detection,
    policy,
  });

  const { riskScore, severity, eventType } = assess(evaluation, detection);
  const requestHash = computeRequestHash({
    agentId: agent.id,
    toolName: tool.name,
    arguments: args,
    resource: resource.target ?? null,
  });
  const decision: PolicyDecision =
    evaluation.decision === "BLOCK"
      ? "BLOCKED"
      : evaluation.decision === "APPROVAL_REQUIRED"
        ? "REVIEW"
        : "ALLOWED";
  const reason = redact(evaluation.reason);
  // A blocked call never runs, so its secrets do not need to be kept.
  const storedArgs = json(decision === "BLOCKED" ? redact(args) : args);

  const { toolCallId, eventId } = await prisma.$transaction(async (tx) => {
    const toolCall = await tx.toolCall.create({
      data: {
        requestId,
        agentId: agent.id,
        sessionId,
        toolName: tool.name,
        arguments: storedArgs,
        resource: resource.target,
        requestHash,
        status: decision === "BLOCKED" ? "BLOCKED" : "PENDING",
        threatAnalysis: {
          create: {
            isMalicious: detection.status === "ok" && detection.isMalicious,
            threatType: detection.status === "ok" ? detection.threatType : "not_analyzed",
            riskScore: detection.status === "ok" ? detection.riskScore : riskScore,
            severity,
            explanation:
              detection.status === "ok"
                ? detection.explanation
                : `Detection was ${detection.status}; the call was not inspected.`,
            detectedData: detection.status === "ok" ? json(redact(detection)) : undefined,
            source: detection.status === "ok" ? detection.detectorVersion : "fail-closed",
          },
        },
      },
    });
    const event = await tx.securityEvent.create({
      data: {
        agentId: agent.id,
        sessionId,
        toolCallId: toolCall.id,
        policyId: policy?.id,
        policyCategory: evaluation.policyCategory,
        matchedRule: evaluation.matchedRule,
        eventType,
        toolName: tool.name,
        summary: reason,
        severity,
        riskScore,
        decision,
        reviewThreshold: policy?.reviewThreshold ?? 60,
      },
    });
    if (decision === "REVIEW") {
      await tx.approval.create({
        data: {
          eventId: event.id,
          agentId: agent.id,
          toolName: tool.name,
          toolArguments: json(args),
          resource: resource.target,
          requestHash,
          policyId: evaluation.policyId,
          policyCategory: evaluation.policyCategory,
          matchedRule: evaluation.matchedRule,
          reason,
          expiresAt: new Date(Date.now() + env.APPROVAL_TTL_MINUTES * 60_000),
        },
      });
    }
    await tx.auditLog.create({
      data: {
        eventId: event.id,
        agentId: agent.id,
        action: `GATEWAY_${evaluation.decision}`,
        actor: "gateway",
        decision,
        riskScore,
        ...auditFields(evaluation),
        details: { requestHash, toolName: tool.name, detectionStatus: detection.status },
      },
    });
    await tx.agent.update({ where: { id: agent.id }, data: { lastSeenAt: event.occurredAt } });
    return { toolCallId: toolCall.id, eventId: event.id };
  });

  const execution =
    decision === "ALLOWED"
      ? await executeAndInspect({
          agent,
          policy,
          sessionId,
          tool,
          args,
          resource,
          toolCallId,
          eventId,
          eventRisk: riskScore,
          decision,
          approved: false,
          actor: "gateway",
        })
      : null;

  const final = execution?.outputWithheld ? execution.evaluation : evaluation;
  const event = await prisma.securityEvent.findUniqueOrThrow({
    where: { id: eventId },
    include: { approval: true, toolCall: { include: { threatAnalysis: true } } },
  });
  return {
    decision: execution?.outputWithheld ? ("BLOCK" as const) : evaluation.decision,
    requiresApproval: evaluation.approvalRequired,
    reason: redact(final.reason),
    policyId: final.policyId,
    policyCategory: final.policyCategory,
    matchedRule: final.matchedRule,
    evaluatedAt: final.evaluatedAt,
    requestHash,
    executed: execution?.executed ?? false,
    outputWithheld: execution?.outputWithheld ?? false,
    output: execution?.output ?? null,
    event: redact(event),
  };
}

/**
 * Entry point for agents connected over MCP. An agent that repeats a call a
 * person has approved gets that approval; any other call starts from scratch.
 */
export async function handleAgentCall(input: {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
}) {
  const tool = findTool(input.toolName);
  const agent = await prisma.agent.findFirst({
    where: { OR: [{ id: input.agentId }, { slug: input.agentId }] },
  });
  const approval =
    tool && agent
      ? await prisma.approval.findFirst({
          where: {
            agentId: agent.id,
            status: "APPROVED",
            usedAt: null,
            executionCount: 0,
            expiresAt: { gt: new Date() },
            requestHash: computeRequestHash({
              agentId: agent.id,
              toolName: tool.name,
              arguments: input.arguments,
              resource: tool.resource(input.arguments).target ?? null,
            }),
            ...(input.sessionId ? { event: { sessionId: input.sessionId } } : {}),
          },
          orderBy: { createdAt: "asc" },
        })
      : null;
  if (!approval) return interceptToolCall(input);

  const run = await executeApprovedToolCall({ approvalId: approval.id });
  return {
    decision: run.outputWithheld ? ("BLOCK" as const) : ("ALLOW" as const),
    reason: run.reason,
    requestHash: run.requestHash,
    executed: run.executed,
    output: run.output,
    event: { id: approval.eventId, approval: null },
  };
}

/**
 * Runs an approved call once. The stored request is what executes; when the
 * agent resubmits its own payload, it must match the approved one exactly.
 */
export async function executeApprovedToolCall(input: {
  approvalId: string;
  request?: { agentId: string; toolName: string; arguments: Record<string, unknown> };
}) {
  const approval = await prisma.approval.findUnique({
    where: { id: input.approvalId },
    include: { agent: true, event: true },
  });
  if (!approval) throw new AppError("Approval request not found", 404, "NOT_FOUND");
  if (approval.usedAt || approval.executionCount > 0) {
    throw new AppError("Approval has already been used", 409, "APPROVAL_ALREADY_USED");
  }
  if (approval.status !== "APPROVED") {
    throw new AppError(
      `Approval cannot be executed in status ${approval.status}`,
      409,
      "APPROVAL_NOT_APPROVED",
    );
  }
  if (approval.expiresAt.getTime() < Date.now()) {
    await prisma.approval.update({ where: { id: approval.id }, data: { status: "EXPIRED" } });
    throw new AppError("Approval request has expired", 409, "APPROVAL_EXPIRED");
  }

  const tool = findTool(approval.toolName);
  const { toolCallId, sessionId } = approval.event;
  if (!tool || !toolCallId || !sessionId) {
    throw new AppError("This approval has no runnable tool call", 409, "APPROVAL_NOT_RUNNABLE");
  }
  const args = approval.toolArguments as Record<string, unknown>;
  const resource = tool.resource(args);
  const candidate = input.request ?? {
    agentId: approval.agentId,
    toolName: approval.toolName,
    arguments: args,
  };
  const incomingTool = findTool(candidate.toolName);
  const incomingHash = computeRequestHash({
    agentId: candidate.agentId === approval.agent.slug ? approval.agentId : candidate.agentId,
    toolName: incomingTool?.name ?? candidate.toolName,
    arguments: candidate.arguments,
    resource: incomingTool?.resource(candidate.arguments).target ?? null,
  });
  if (incomingHash !== approval.requestHash) {
    throw new AppError(
      "Request payload does not match the approved request binding",
      409,
      "APPROVAL_BINDING_MISMATCH",
    );
  }

  // Permissions, policy and threat signals may have changed since the review.
  const [policy, detection] = await Promise.all([
    policiesRepo.findEffectivePolicy(approval.agentId, tool.name),
    analyzeToolCall({
      request_id: toolCallId,
      agent_id: approval.agent.slug,
      session_id: sessionId,
      stage: "pre_execution",
      tool_name: tool.downstream,
      arguments: args,
      resource: resource.target ?? null,
      untrusted_content: null,
    }),
  ]);
  const revalidation = await authorize({
    agent: approval.agent,
    args,
    sessionId,
    toolName: tool.name,
    actionType: tool.actionType,
    resource,
    detection,
    policy,
    approved: true,
  });
  if (revalidation.decision === "BLOCK") {
    await prisma.auditLog.create({
      data: {
        eventId: approval.eventId,
        agentId: approval.agentId,
        action: "GATEWAY_REVALIDATION_BLOCKED",
        actor: "gateway",
        decision: "BLOCKED",
        riskScore: approval.event.riskScore,
        ...auditFields(revalidation),
      },
    });
    throw new AppError(
      `Revalidation blocked execution: ${redact(revalidation.reason)}`,
      403,
      "REVALIDATION_BLOCKED",
    );
  }

  // Claim before running, so two simultaneous requests cannot both execute.
  const claimed = await prisma.approval.updateMany({
    where: { id: approval.id, status: "APPROVED", usedAt: null, executionCount: 0 },
    data: { usedAt: new Date(), executionCount: 1 },
  });
  if (claimed.count === 0) {
    throw new AppError("Approval has already been used", 409, "APPROVAL_ALREADY_USED");
  }

  const execution = await executeAndInspect({
    agent: approval.agent,
    policy,
    sessionId,
    tool,
    args,
    resource,
    toolCallId,
    eventId: approval.eventId,
    eventRisk: approval.event.riskScore,
    decision: "APPROVED",
    approved: true,
    actor: currentActor() ?? approval.reviewedBy ?? "console-reviewer",
  });
  return {
    approvalId: approval.id,
    requestHash: approval.requestHash,
    executed: execution.executed,
    outputWithheld: execution.outputWithheld,
    output: execution.output,
    reason: redact(execution.evaluation.reason),
  };
}
