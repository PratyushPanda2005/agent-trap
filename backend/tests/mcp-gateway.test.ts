import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayMcpServer } from "../src/mcp/gateway-mcp-server";
import { env } from "../src/config/env";
import { analyzeToolCall } from "../src/services/detection.service";
import { callDownstreamTool } from "../src/services/mcp-client.service";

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

test("the MCP gateway lists only granted tools and reports ALLOW, BLOCK and APPROVAL_REQUIRED", async () => {
  const calls: string[] = [];
  const event = { id: "evt-1", approval: { id: "apr-1", expiresAt: new Date().toISOString() } };
  const gatewayServer = await createGatewayMcpServer({
    agentId: "research-agent",
    allowedTools: ["file.list", "file.read", "email.send", "email.read"],
    deniedTools: ["email.read"],
    intercept: async (input) => {
      calls.push(input.toolName);
      const base = { reason: "test", requestHash: "hash", event, executed: false, output: null };
      if (input.toolName === "list_files") {
        const downstream = await callDownstreamTool(input.toolName, input.arguments);
        return { ...base, decision: "ALLOW", executed: true, output: downstream.content };
      }
      return { ...base, decision: input.toolName === "read_file" ? "BLOCK" : "APPROVAL_REQUIRED" };
    },
  });

  const client = new Client({ name: "test-agent-client", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([gatewayServer.connect(serverTransport), client.connect(clientTransport)]);
  const invoke = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    return { isError: result.isError, text: (result.content as Array<{ text: string }>)[0].text };
  };

  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), ["list_files", "read_file", "send_email"]);

    const allowed = await invoke("list_files", { directory: "/workspace/docs" });
    assert.notEqual(allowed.isError, true);
    assert.match(allowed.text, /architecture\.md/);

    const blocked = await invoke("read_file", { path: "/workspace/secrets.env" });
    assert.equal(blocked.isError, true);
    assert.equal(JSON.parse(blocked.text).decision, "BLOCK");

    const held = await invoke("send_email", { to: "a@example.com", subject: "s", body: "b" });
    assert.equal(held.isError, true);
    assert.equal(JSON.parse(held.text).approvalId, "apr-1");
    assert.deepEqual(calls, ["list_files", "read_file", "send_email"]);
  } finally {
    await client.close();
    await gatewayServer.close();
  }
});
