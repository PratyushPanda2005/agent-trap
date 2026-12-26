import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayMcpServer } from "../src/mcp/gateway-mcp-server";
import { env } from "../src/config/env";
import { analyzeToolCall } from "../src/services/detection.service";
import { callDownstreamTool } from "../src/services/mcp-client.service";
import { evaluatePolicy } from "../src/services/policy-engine.service";
import { computeRequestHash } from "../src/utils/request-hash";

test("analyzeToolCall mock mode classifies prompt injection, sensitive data, high-risk, and normal calls", async () => {
  const prevMode = env.DETECTION_MODE;
  env.DETECTION_MODE = "mock";
  try {
  const injection = await analyzeToolCall({
    request_id: "req-1",
    agent_id: "research-agent",
    session_id: null,
    stage: "pre_execution",
    tool_name: "read_email",
    arguments: { emailId: "email-002" },
    resource: "email-002",
    untrusted_content: null,
  });
  assert.equal(injection.available, true);
  assert.equal(injection.isMalicious, true);
  assert.equal(injection.threatType, "prompt_injection");
  assert.equal(injection.riskScore, 96);

  const sensitive = await analyzeToolCall({
    request_id: "req-2",
    agent_id: "code-agent",
    session_id: null,
    stage: "pre_execution",
    tool_name: "read_file",
    arguments: { path: "/workspace/secrets.env" },
    resource: "/workspace/secrets.env",
    untrusted_content: null,
  });
  assert.equal(sensitive.isMalicious, true);
  assert.equal(sensitive.threatType, "sensitive_data_exposure");

  const highRisk = await analyzeToolCall({
    request_id: "req-3",
    agent_id: "support-agent",
    session_id: null,
    stage: "pre_execution",
    tool_name: "send_email",
    arguments: { to: "user@example.com", subject: "Hi", body: "Hello" },
    resource: "user@example.com",
    untrusted_content: null,
  });
  assert.equal(highRisk.isMalicious, false);
  assert.equal(highRisk.riskScore, 68);

  const normal = await analyzeToolCall({
    request_id: "req-4",
    agent_id: "research-agent",
    session_id: null,
    stage: "pre_execution",
    tool_name: "list_files",
    arguments: { directory: "/workspace/docs" },
    resource: "/workspace/docs",
    untrusted_content: null,
  });
  assert.equal(normal.isMalicious, false);
  assert.equal(normal.riskScore, 12);
  } finally {
    env.DETECTION_MODE = prevMode;
  }
});

test("Agent-facing MCP Gateway discovers permitted tools and enforces ALLOW, BLOCK, and APPROVAL_REQUIRED", async () => {
  const prevMode = env.DETECTION_MODE;
  env.DETECTION_MODE = "mock";
  const interceptedCalls: string[] = [];

  const gatewayServer = await createGatewayMcpServer({
    agentId: "research-agent",
    sessionId: "sess-test-1",
    deniedTools: ["read_email"],
    intercept: async (input) => {
      interceptedCalls.push(input.toolName);
      const detection = await analyzeToolCall({
        request_id: "req-gw-1",
        agent_id: input.agentId,
        session_id: input.sessionId ?? null,
        stage: "pre_execution",
        tool_name: input.toolName,
        arguments: input.arguments,
        resource: input.resource ?? null,
        untrusted_content: null,
      });

      const evaluation = await evaluatePolicy({
        agent: {
          id: input.agentId,
          status: "ACTIVE",
          allowedTools: [],
          deniedTools: ["read_email"],
          allowedResources: [],
        },
        toolName: input.toolName,
        resource: input.resource,
        arguments: input.arguments,
        detection,
      });

      const requestHash = computeRequestHash({
        agentId: input.agentId,
        toolName: input.toolName,
        arguments: input.arguments,
        resource: input.resource ?? null,
      });

      if (evaluation.decision === "ALLOW") {
        const downstream = await callDownstreamTool(
          input.toolName,
          input.arguments,
        );
        return {
          decision: "ALLOW",
          requiresApproval: false,
          reason: evaluation.reason,
          requestHash,
          toolCall: { requestId: "req-allow", executionResult: downstream },
          event: { id: "evt-allow" },
          approval: null,
        };
      }

      if (evaluation.decision === "APPROVAL_REQUIRED") {
        return {
          decision: "APPROVAL_REQUIRED",
          requiresApproval: true,
          reason: evaluation.reason,
          requestHash,
          toolCall: { requestId: "req-review" },
          event: { id: "evt-review" },
          approval: { id: "apr-1", expiresAt: new Date().toISOString() },
        };
      }

      return {
        decision: "BLOCK",
        requiresApproval: false,
        reason: evaluation.reason,
        requestHash,
        toolCall: { requestId: "req-block" },
        event: { id: "evt-block" },
        approval: null,
      };
    },
  });

  const client = new Client({
    name: "test-agent-client",
    version: "0.1.0",
  });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  await Promise.all([
    gatewayServer.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  try {
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((t) => t.name).sort(),
      ["list_files", "read_file", "search_documents", "send_email"],
    );

    const allowedRes = await client.callTool({
      name: "list_files",
      arguments: { directory: "/workspace/docs" },
    });
    assert.notEqual(allowedRes.isError, true);
    const allowedText = (allowedRes.content as Array<{ text: string }>)[0].text;
    assert.match(allowedText, /architecture\.md/);

    const blockedRes = await client.callTool({
      name: "read_file",
      arguments: { path: "/workspace/secrets.env" },
    });
    assert.equal(blockedRes.isError, true);
    const blockedPayload = JSON.parse(
      (blockedRes.content as Array<{ text: string }>)[0].text,
    ) as { decision: string; blocked: boolean };
    assert.equal(blockedPayload.decision, "BLOCK");
    assert.equal(blockedPayload.blocked, true);

    const reviewRes = await client.callTool({
      name: "send_email",
      arguments: {
        to: "partner@example.com",
        subject: "Report",
        body: "Summary attached",
      },
    });
    assert.equal(reviewRes.isError, true);
    const reviewPayload = JSON.parse(
      (reviewRes.content as Array<{ text: string }>)[0].text,
    ) as { decision: string; approvalRequired: boolean; approvalId: string };
    assert.equal(reviewPayload.decision, "APPROVAL_REQUIRED");
    assert.equal(reviewPayload.approvalRequired, true);
    assert.equal(reviewPayload.approvalId, "apr-1");

    assert.deepEqual(interceptedCalls, [
      "list_files",
      "read_file",
      "send_email",
    ]);
  } finally {
    env.DETECTION_MODE = prevMode;
    await client.close();
    await gatewayServer.close();
  }
});

