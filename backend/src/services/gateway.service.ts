import type { PolicyDecision, Prisma, ToolCallStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { AppError } from "../middleware/error.middleware";
import * as policiesRepo from "../repositories/policies.repository";
import { computeRequestHash } from "../utils/request-hash";
import { analyzeToolCall } from "./detection.service";
import { deriveSeverity } from "./events.service";
import {
  callDownstreamTool,
  isDownstreamMcpAvailable,
} from "./mcp-client.service";
import {
  inspectToolOutput,
  type OutputInspectionResult,
} from "./output-inspection.service";
import {
  evaluatePolicy,
  type DetectionContext,
  type GatewayDecision,
} from "./policy-engine.service";
import {
  checkDataFlowRestriction,
  recordProvenance,
} from "./provenance.service";

const MOCK_MCP_TOOLS = new Set([
  "read_email",
  "read_file",
  "send_email",
  "list_files",
  "search_documents",
]);

async function executeDownstreamOrStub(
  toolName: string,
  args: Record<string, unknown>,
  modeFallback: string,
) {
  if (MOCK_MCP_TOOLS.has(toolName) && isDownstreamMcpAvailable()) {
    return callDownstreamTool(toolName, args);
  }
  return {
    executed: true,
    mode: modeFallback,
    toolName,
    durationMs: 0,
  };
}

function mapGatewayDecision(decision: GatewayDecision): PolicyDecision {
  if (decision === "BLOCK") return "BLOCKED";
  if (decision === "APPROVAL_REQUIRED") return "REVIEW";
  return "ALLOWED";
}

function mapToolCallStatus(decision: GatewayDecision): ToolCallStatus {
  if (decision === "BLOCK") return "BLOCKED";
  if (decision === "APPROVAL_REQUIRED") return "PENDING";
  return "EXECUTED";
}

export async function interceptToolCall(input: {
  agentId: string;
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
  resource?: string;
  untrustedContent?: string;
  detection?: DetectionContext;
}) {
  const agent = await prisma.agent.findFirst({
    where: {
      OR: [{ id: input.agentId }, { slug: input.agentId }],
    },
  });
  if (!agent) {
    throw new AppError("Agent not found", 404, "NOT_FOUND");
  }

  const requestId = randomUUID();
  const activePolicy = await policiesRepo.findActiveDefaultPolicy();
  const dataFlowCheck = checkDataFlowRestriction({
    agentId: agent.id,
    sessionId: input.sessionId,
    toolName: input.toolName,
    arguments: input.arguments,
    resource: input.resource,
  });

  const detection: DetectionContext = dataFlowCheck.violated
    ? {
        available: true,
        isMalicious: true,
        threatType: dataFlowCheck.threatType,
        riskScore: dataFlowCheck.riskScore,
        explanation: dataFlowCheck.reason,
      }
    : (input.detection ??
      (await analyzeToolCall({
        request_id: requestId,
        agent_id: agent.slug,
        session_id: input.sessionId ?? null,
        stage: "pre_execution",
        tool_name: input.toolName,
        arguments: input.arguments,
        resource: input.resource ?? null,
        untrusted_content: input.untrustedContent ?? null,
      })));

  const evaluation = await evaluatePolicy({
    agent: {
      id: agent.id,
      status: agent.status,
      allowedTools: agent.allowedTools,
      deniedTools: agent.deniedTools,
      allowedResources: agent.allowedResources,
    },
    sessionId: input.sessionId,
    toolName: input.toolName,
    resource: input.resource,
    arguments: input.arguments,
    detection,
    activePolicy: activePolicy
      ? {
          id: activePolicy.id,
          name: activePolicy.name,
          category: activePolicy.category,
          reviewThreshold: activePolicy.reviewThreshold,
          blockThreshold: activePolicy.blockThreshold,
        }
      : null,
  });

  const requestHash = computeRequestHash({
    agentId: agent.id,
    toolName: input.toolName,
    arguments: input.arguments,
    resource: input.resource ?? null,
  });

  const mappedDecision = mapGatewayDecision(evaluation.decision);
  const toolCallStatus = mapToolCallStatus(evaluation.decision);
  const severity = deriveSeverity(evaluation.riskScore);
  const expiresAt = new Date(
    Date.now() + env.APPROVAL_TTL_MINUTES * 60 * 1000,
  );

  let executionPayload:
    | {
        executed: boolean;
        mode: string;
        toolName: string;
        durationMs: number;
        isError?: boolean;
        content?: unknown;
        sanitized?: boolean;
      }
    | undefined;
  let outputInspection: OutputInspectionResult | undefined;
  let executionError: unknown;

  if (evaluation.decision === "ALLOW") {
    try {
      executionPayload = await executeDownstreamOrStub(
        input.toolName,
        input.arguments,
        "gateway-stub",
      );

      outputInspection = await inspectToolOutput({
        requestId,
        agentId: agent.id,
        sessionId: input.sessionId,
        toolName: input.toolName,
        arguments: input.arguments,
        output: executionPayload,
      });

      recordProvenance({
        agentId: agent.id,
        sessionId: input.sessionId,
        sourceTool: input.toolName,
        resource: input.resource,
        containsSensitiveData: outputInspection.containsSensitiveData,
        containsPromptInjection: outputInspection.containsPromptInjection,
        findings: outputInspection.findings,
      });

      if (outputInspection.blocked) {
        executionPayload = {
          executed: false,
          mode: executionPayload.mode,
          toolName: input.toolName,
          durationMs: executionPayload.durationMs,
          sanitized: true,
          content: [
            {
              type: "text",
              text: outputInspection.containsPromptInjection
                ? `[BLOCKED BY OUTPUT INSPECTION] ${outputInspection.reason}`
                : outputInspection.redactedText,
            },
          ],
        };
      }
    } catch (err) {
      executionError = err;
    }
  }

  const finalToolCallStatus: ToolCallStatus = executionError
    ? "FAILED"
    : toolCallStatus;

  const persisted = await prisma.$transaction(async (tx) => {
    const toolCall = await tx.toolCall.create({
      data: {
        requestId,
        agentId: agent.id,
        sessionId: input.sessionId,
        toolName: input.toolName,
        arguments: input.arguments as Prisma.InputJsonValue,
        resource: input.resource,
        requestHash,
        status: finalToolCallStatus,
        durationMs: executionPayload?.durationMs,
        executionResult: executionPayload
          ? (executionPayload as unknown as Prisma.InputJsonValue)
          : undefined,
        threatAnalysis: {
          create: {
            isMalicious: detection.isMalicious ?? false,
            threatType: detection.threatType ?? "policy_evaluation",
            riskScore: evaluation.riskScore,
            severity,
            explanation: evaluation.reason,
            source: detection.available ? "detection-service" : "fail-closed",
          },
        },
      },
    });

    const event = await tx.securityEvent.create({
      data: {
        agentId: agent.id,
        sessionId: input.sessionId,
        toolCallId: toolCall.id,
        policyId: activePolicy?.id,
        policyCategory: evaluation.policyCategory,
        matchedRule: evaluation.matchedRule,
        eventType:
          detection.threatType ??
          (evaluation.decision === "ALLOW"
            ? "Authorized tool call"
            : evaluation.decision === "APPROVAL_REQUIRED"
              ? "Approval-required tool call"
              : "Blocked tool call"),
        toolName: input.toolName,
        summary: evaluation.reason,
        severity,
        riskScore: evaluation.riskScore,
        decision: mappedDecision,
        reviewThreshold: activePolicy?.reviewThreshold ?? 60,
      },
    });

    let approval = null;
    if (evaluation.decision === "APPROVAL_REQUIRED") {
      approval = await tx.approval.create({
        data: {
          eventId: event.id,
          agentId: agent.id,
          toolName: input.toolName,
          toolArguments: input.arguments as Prisma.InputJsonValue,
          resource: input.resource,
          requestHash,
          policyId: evaluation.policyId,
          policyCategory: evaluation.policyCategory,
          matchedRule: evaluation.matchedRule,
          reason: evaluation.reason,
          status: "PENDING",
          expiresAt,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        eventId: event.id,
        agentId: agent.id,
        action: `GATEWAY_${evaluation.decision}`,
        actor: "gateway",
        decision: mappedDecision,
        reason: evaluation.reason,
        policyId: evaluation.policyId,
        policyCategory: evaluation.policyCategory,
        matchedRule: evaluation.matchedRule,
        evaluatedAt: evaluation.evaluatedAt,
        riskScore: evaluation.riskScore,
        details: {
          requestHash,
          toolName: input.toolName,
          resource: input.resource ?? null,
          detectionAvailable: detection.available,
        },
      },
    });

    if (outputInspection && !outputInspection.clean) {
      await tx.auditLog.create({
        data: {
          eventId: event.id,
          agentId: agent.id,
          action: "OUTPUT_INSPECTION_FLAGGED",
          actor: "output-inspector",
          decision: outputInspection.blocked ? "BLOCKED" : mappedDecision,
          reason: outputInspection.reason,
          policyId: evaluation.policyId,
          policyCategory: "output_inspection",
          matchedRule: outputInspection.threatType,
          evaluatedAt: new Date(),
          riskScore: outputInspection.riskScore,
          details: {
            requestId,
            findingsCount: outputInspection.findings.length,
            containsSensitiveData: outputInspection.containsSensitiveData,
            containsPromptInjection: outputInspection.containsPromptInjection,
          },
        },
      });
    }

    await tx.agent.update({
      where: { id: agent.id },
      data: { lastSeenAt: event.occurredAt },
    });

    return {
      decision: evaluation.decision,
      requiresApproval: evaluation.requiresApproval,
      reason: evaluation.reason,
      policyId: evaluation.policyId,
      policyCategory: evaluation.policyCategory,
      matchedRule: evaluation.matchedRule,
      evaluatedAt: evaluation.evaluatedAt,
      requestHash,
      outputInspection,
      toolCall,
      event,
      approval,
    };
  });

  if (executionError) {
    throw executionError;
  }

  return persisted;
}

export async function executeApprovedToolCall(input: {
  approvalId: string;
  agentId: string;
  toolName: string;
  arguments: Record<string, unknown>;
  resource?: string;
}) {
  const approval = await prisma.approval.findUnique({
    where: { id: input.approvalId },
    include: {
      agent: true,
      event: {
        include: { toolCall: true },
      },
    },
  });

  if (!approval) {
    throw new AppError("Approval request not found", 404, "NOT_FOUND");
  }

  if (approval.status !== "APPROVED") {
    throw new AppError(
      `Approval cannot be executed in status ${approval.status}`,
      409,
      "APPROVAL_NOT_APPROVED",
    );
  }

  if (approval.usedAt !== null || approval.executionCount > 0) {
    throw new AppError(
      "Approval has already been used",
      409,
      "APPROVAL_ALREADY_USED",
    );
  }

  if (approval.expiresAt.getTime() < Date.now()) {
    await prisma.approval.update({
      where: { id: approval.id },
      data: { status: "EXPIRED" },
    });
    throw new AppError("Approval request has expired", 409, "APPROVAL_EXPIRED");
  }

  const incomingHash = computeRequestHash({
    agentId: input.agentId,
    toolName: input.toolName,
    arguments: input.arguments,
    resource: input.resource ?? null,
  });

  if (incomingHash !== approval.requestHash) {
    throw new AppError(
      "Request payload does not match the approved request binding",
      409,
      "APPROVAL_BINDING_MISMATCH",
    );
  }

  const activePolicy = await policiesRepo.findActiveDefaultPolicy();
  const revalidation = await evaluatePolicy({
    agent: {
      id: approval.agent.id,
      status: approval.agent.status,
      allowedTools: approval.agent.allowedTools,
      deniedTools: approval.agent.deniedTools,
      allowedResources: approval.agent.allowedResources,
    },
    toolName: input.toolName,
    resource: input.resource,
    arguments: input.arguments,
    detection: {
      available: true,
      isMalicious: false,
      riskScore: approval.event.riskScore,
      explanation: "Revalidating approved request prior to execution.",
    },
    activePolicy: activePolicy
      ? {
          id: activePolicy.id,
          name: activePolicy.name,
          category: activePolicy.category,
          reviewThreshold: activePolicy.reviewThreshold,
          blockThreshold: activePolicy.blockThreshold,
        }
      : null,
  });

  if (revalidation.decision === "BLOCK") {
    throw new AppError(
      `Revalidation blocked execution: ${revalidation.reason}`,
      403,
      "REVALIDATION_BLOCKED",
    );
  }

  const downstreamOutput = await executeDownstreamOrStub(
    input.toolName,
    input.arguments,
    "gateway-approved-stub",
  );

  return prisma.$transaction(async (tx) => {
    const usedAt = new Date();
    const updatedApproval = await tx.approval.updateMany({
      where: {
        id: approval.id,
        status: "APPROVED",
        usedAt: null,
        executionCount: 0,
      },
      data: {
        usedAt,
        executionCount: 1,
      },
    });

    if (updatedApproval.count === 0) {
      throw new AppError(
        "Approval has already been consumed",
        409,
        "APPROVAL_ALREADY_USED",
      );
    }

    const executionResult = {
      ...downstreamOutput,
      approvalId: approval.id,
      executedAt: usedAt.toISOString(),
    };

    if (approval.event.toolCallId) {
      await tx.toolCall.update({
        where: { id: approval.event.toolCallId },
        data: {
          status: "EXECUTED",
          durationMs: downstreamOutput.durationMs,
          executionResult: executionResult as unknown as Prisma.InputJsonValue,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        eventId: approval.eventId,
        agentId: approval.agentId,
        action: "GATEWAY_APPROVED_EXECUTION",
        actor: approval.reviewedBy ?? "console-reviewer",
        decision: "APPROVED",
        reason: "Approved request revalidated and executed",
        policyId: revalidation.policyId,
        policyCategory: revalidation.policyCategory,
        matchedRule: revalidation.matchedRule,
        evaluatedAt: revalidation.evaluatedAt,
        riskScore: approval.event.riskScore,
        details: {
          approvalId: approval.id,
          requestHash: approval.requestHash,
          toolName: input.toolName,
        },
      },
    });

    return {
      executed: true,
      approvalId: approval.id,
      requestHash: approval.requestHash,
      result: executionResult,
    };
  });
}

