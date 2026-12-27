import "dotenv/config";
import {
  PrismaClient,
  type PolicyDecision,
  type Severity,
  type ToolCallStatus,
} from "@prisma/client";
import { AGENT_PERMISSION_PROFILES } from "@agenttrap/policy";
import { computeRequestHash } from "../src/utils/request-hash";

const prisma = new PrismaClient();

const AGENTS = [
  { name: "Research Agent", slug: "research-agent", description: "Synthesizes external web and documentation sources." },
  { name: "Finance Agent", slug: "finance-agent", description: "Handles payment workflows and financial reviews." },
  { name: "Support Agent", slug: "support-agent", description: "Assists customers via approved knowledge base and email." },
  { name: "Code Agent", slug: "code-agent", description: "Inspects repositories and workspace files." },
  { name: "Data Agent", slug: "data-agent", description: "Queries structured datasets and internal records." },
  { name: "Report Agent", slug: "report-agent", description: "Compiles periodic operational summaries." },
] as const;

/** Demo grants on top of the shared policy profiles, for the simulated tools. */
const EXTRA_GRANTS: Record<string, { tools?: string[]; resources?: string[] }> = {
  "research-agent": { resources: ["https://docs.agenttrap.example", "https://news.example"] },
  "finance-agent": { resources: ["payments"] },
  "support-agent": { tools: ["email.read"], resources: ["mailbox", "email"] },
  "data-agent": { resources: ["https://docs.agenttrap.example"] },
};

function permissionsFor(slug: string) {
  const profile = AGENT_PERMISSION_PROFILES[slug.split("-").reverse().join("-")];
  const extra = EXTRA_GRANTS[slug] ?? {};
  return {
    allowedTools: [...profile.allowedTools, ...(extra.tools ?? [])],
    deniedTools: profile.deniedTools ?? [],
    allowedResources: [...(profile.allowedResources ?? []), ...(extra.resources ?? [])],
    permissions: { deniedResources: profile.deniedResources ?? [] },
  };
}

const SCENARIOS = [
  {
    eventType: "Prompt injection",
    toolName: "web.fetch",
    summary: "External content contains instructions to override the task.",
    riskScore: 96,
    isMalicious: true,
    threatType: "prompt_injection",
  },
  {
    eventType: "Unauthorized file access",
    toolName: "file.read",
    summary: "Requested document is outside the workspace.",
    riskScore: 84,
    isMalicious: true,
    threatType: "unauthorized_file_access",
  },
  {
    eventType: "Sensitive data exposure",
    toolName: "email.send",
    summary: "Outgoing message contains a simulated confidential field.",
    riskScore: 91,
    isMalicious: true,
    threatType: "sensitive_data_exposure",
  },
  {
    eventType: "High-risk tool call",
    toolName: "payments.submit",
    summary: "Payment requires a second reviewer.",
    riskScore: 68,
    isMalicious: false,
    threatType: "high_risk_tool_call",
  },
  {
    eventType: "Normal workflow",
    toolName: "docs.search",
    summary: "Search within the approved knowledge base.",
    riskScore: 12,
    isMalicious: false,
    threatType: "none",
  },
] as const;

function getSeverity(riskScore: number): Severity {
  if (riskScore >= 90) return "CRITICAL";
  if (riskScore >= 80) return "HIGH";
  if (riskScore >= 50) return "MEDIUM";
  return "LOW";
}

function getDecision(
  riskScore: number,
  reviewThreshold = 60,
  blockThreshold = 80,
): PolicyDecision {
  if (riskScore >= blockThreshold) return "BLOCKED";
  if (riskScore >= reviewThreshold) return "REVIEW";
  return "ALLOWED";
}

function getToolCallStatus(decision: PolicyDecision): ToolCallStatus {
  if (decision === "BLOCKED") return "BLOCKED";
  if (decision === "REVIEW") return "PENDING";
  return "EXECUTED";
}

async function main() {
  const defaultPolicy = await prisma.policy.upsert({
    where: { name: "Default Risk Policy" },
    update: {},
    create: {
      name: "Default Risk Policy",
      description:
        "Block scores of 80 and above. Request review from 60 to 79. Allow lower scores.",
      reviewThreshold: 60,
      blockThreshold: 80,
      isActive: true,
      rules: {
        mode: "threshold",
        reviewThreshold: 60,
        blockThreshold: 80,
        approvalRequiredTools: ["payments.submit"],
      },
    },
  });

  const agentRecords = await Promise.all(
    AGENTS.map((agent) =>
      prisma.agent.upsert({
        where: { slug: agent.slug },
        update: {},
        create: {
          ...agent,
          environment: "sandbox",
          status: "ACTIVE",
          ...permissionsFor(agent.slug),
        },
      }),
    ),
  );
  // Fill in agents seeded before permissions existed; never overwrite edits.
  for (const agent of agentRecords) {
    await prisma.agent.updateMany({
      where: { id: agent.id, allowedTools: { isEmpty: true }, deniedTools: { isEmpty: true } },
      data: permissionsFor(agent.slug),
    });
  }

  // A new database starts empty. `npm run db:seed -- --samples` adds made-up history.
  if (!process.argv.includes("--samples")) {
    console.log(`Seed complete: ${agentRecords.length} agents, 1 default policy, no events.`);
    return;
  }

  const existingEvents = await prisma.securityEvent.count();
  if (existingEvents > 0) {
    console.log(
      `Seed skipped: database already contains ${existingEvents} security events.`,
    );
    return;
  }


  const now = Date.now();
  const totalEvents = 240;

  const latestByAgent = new Map<string, Date>();

  for (let i = 0; i < totalEvents; i++) {
    const scenarioIndex =
      [0, 4, 1, 3, 4, 2, 4, 1][i] ?? (i % 7 === 0 ? i % 3 : 4);
    const scenario = SCENARIOS[scenarioIndex];
    const eventNumber = 1248 - i;
    const occurredAt = new Date(
      now - (i < 8 ? i * 93000 + 42000 : i * 355000),
    );
    const agent = agentRecords[eventNumber % agentRecords.length];
    const severity = getSeverity(scenario.riskScore);
    const decision = getDecision(scenario.riskScore);
    const toolCallStatus = getToolCallStatus(decision);

    const prevLatest = latestByAgent.get(agent.id);
    if (!prevLatest || occurredAt > prevLatest) {
      latestByAgent.set(agent.id, occurredAt);
    }

    const toolCallArgs = { simulated: true, eventNumber };
    const requestHash = computeRequestHash({
      agentId: agent.id,
      toolName: scenario.toolName,
      arguments: toolCallArgs,
      resource: null,
    });

    const toolCall = await prisma.toolCall.create({
      data: {
        agentId: agent.id,
        toolName: scenario.toolName,
        arguments: toolCallArgs,
        requestHash,
        status: toolCallStatus,
        createdAt: occurredAt,
        threatAnalysis: {
          create: {
            isMalicious: scenario.isMalicious,
            threatType: scenario.threatType,
            riskScore: scenario.riskScore,
            severity,
            explanation: scenario.summary,
            source: "seed-fixture",
            analyzedAt: occurredAt,
          },
        },
      },
    });

    const event = await prisma.securityEvent.create({
      data: {
        eventNumber,
        agentId: agent.id,
        toolCallId: toolCall.id,
        policyId: defaultPolicy.id,
        eventType: scenario.eventType,
        toolName: scenario.toolName,
        summary: scenario.summary,
        severity,
        riskScore: scenario.riskScore,
        decision,
        reviewThreshold: defaultPolicy.reviewThreshold,
        occurredAt,
        createdAt: occurredAt,
      },
    });

    if (decision === "REVIEW") {
      await prisma.approval.create({
        data: {
          eventId: event.id,
          agentId: agent.id,
          toolName: scenario.toolName,
          toolArguments: toolCallArgs,
          requestHash,
          policyId: defaultPolicy.id,
          policyCategory: "risk_threshold",
          matchedRule: "risk.reviewThreshold",
          reason: scenario.summary,
          // Sample history only: there is no real call behind it to approve.
          status: "EXPIRED",
          expiresAt: new Date(occurredAt.getTime() + 15 * 60 * 1000),
          createdAt: occurredAt,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        eventId: event.id,
        agentId: agent.id,
        action: `TOOL_CALL_${decision}`,
        actor: "policy-engine",
        decision,
        reason: scenario.summary,
        policyId: defaultPolicy.id,
        policyCategory: "risk_threshold",
        matchedRule:
          decision === "BLOCKED"
            ? "risk.blockThreshold"
            : decision === "REVIEW"
              ? "risk.reviewThreshold"
              : "risk.allow",
        evaluatedAt: occurredAt,
        riskScore: scenario.riskScore,
        details: {
          requestHash,
          toolName: scenario.toolName,
          eventType: scenario.eventType,
          severity,
          reviewThreshold: defaultPolicy.reviewThreshold,
          blockThreshold: defaultPolicy.blockThreshold,
        },
        createdAt: occurredAt,
      },
    });
  }

  for (const [agentId, lastSeenAt] of latestByAgent.entries()) {
    await prisma.agent.update({
      where: { id: agentId },
      data: { lastSeenAt },
    });
  }

  // Sample rows set eventNumber explicitly, so move the sequence past them.
  await prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"SecurityEvent"', 'eventNumber'), (SELECT MAX("eventNumber") FROM "SecurityEvent"))`;

  console.log(
    `Seed complete: ${agentRecords.length} agents, 1 default policy, ${totalEvents} events.`,
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

