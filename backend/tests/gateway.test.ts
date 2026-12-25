import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app";
import { evaluatePolicy } from "../src/services/policy-engine.service";
import { computeRequestHash } from "../src/utils/request-hash";

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

const activeAgent = {
  id: "agent-1",
  status: "ACTIVE",
  allowedTools: [] as string[],
  deniedTools: [] as string[],
  allowedResources: [] as string[],
};

test("computeRequestHash is deterministic across key ordering", () => {
  const h1 = computeRequestHash({
    agentId: "agent-1",
    toolName: "payments.submit",
    arguments: { b: 2, a: 1 },
    resource: "account:123",
  });
  const h2 = computeRequestHash({
    agentId: "agent-1",
    toolName: "payments.submit",
    arguments: { a: 1, b: 2 },
    resource: "account:123",
  });
  assert.equal(h1, h2);
});

test("evaluatePolicy fails closed with BLOCK when detection is unavailable", async () => {
  const result = await evaluatePolicy({
    agent: activeAgent,
    toolName: "docs.search",
    arguments: { query: "policy" },
    detection: { available: false },
  });
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyCategory, "detection_fallback");
  assert.equal(result.matchedRule, "detection.unavailable.block");
});

test("evaluatePolicy enforces agent deniedTools, allowedTools, and allowedResources", async () => {
  const denied = await evaluatePolicy({
    agent: { ...activeAgent, deniedTools: ["email.send"] },
    toolName: "email.send",
    arguments: {},
    detection: { available: true, riskScore: 10 },
  });
  assert.equal(denied.decision, "BLOCK");
  assert.equal(denied.matchedRule, "agent.deniedTools");

  const notAllowed = await evaluatePolicy({
    agent: { ...activeAgent, allowedTools: ["docs.search"] },
    toolName: "file.read",
    arguments: {},
    detection: { available: true, riskScore: 10 },
  });
  assert.equal(notAllowed.decision, "BLOCK");
  assert.equal(notAllowed.matchedRule, "agent.allowedTools");

  const badResource = await evaluatePolicy({
    agent: { ...activeAgent, allowedResources: ["/workspace/"] },
    toolName: "file.read",
    resource: "/etc/passwd",
    arguments: {},
    detection: { available: true, riskScore: 10 },
  });
  assert.equal(badResource.decision, "BLOCK");
  assert.equal(badResource.matchedRule, "agent.allowedResources");
});

test("evaluatePolicy returns ALLOW, APPROVAL_REQUIRED, and BLOCK by thresholds", async () => {
  const allow = await evaluatePolicy({
    agent: activeAgent,
    toolName: "docs.search",
    arguments: {},
    detection: { available: true, riskScore: 12 },
  });
  assert.equal(allow.decision, "ALLOW");
  assert.equal(allow.requiresApproval, false);

  const review = await evaluatePolicy({
    agent: activeAgent,
    toolName: "payments.submit",
    arguments: {},
    detection: { available: true, riskScore: 68 },
  });
  assert.equal(review.decision, "APPROVAL_REQUIRED");
  assert.equal(review.requiresApproval, true);

  const block = await evaluatePolicy({
    agent: activeAgent,
    toolName: "web.fetch",
    arguments: {},
    detection: { available: true, isMalicious: true, riskScore: 96 },
  });
  assert.equal(block.decision, "BLOCK");
  assert.equal(block.requiresApproval, false);
});

test("POST /api/gateway/intercept validates request payload", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/gateway/intercept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolName: "" }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });
});

test("GET /api/gateway/tools discovers all 5 tools from built mock-mcp-server", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/gateway/tools`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: Array<{ name: string }>;
    };
    assert.equal(body.success, true);
    assert.deepEqual(
      body.data.map((tool) => tool.name).sort(),
      [
        "list_files",
        "read_email",
        "read_file",
        "search_documents",
        "send_email",
      ],
    );
  });
});

