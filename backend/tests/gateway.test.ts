import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app";
import { evaluatePolicy } from "../src/services/policy-engine.service";
import { findTool } from "../src/services/tool-registry";
import { redact } from "../src/utils/redact";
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

const analysis = {
  available: true as const,
  status: "ok" as const,
  isMalicious: false,
  threatType: "none",
  riskScore: 10,
  sensitiveDataDetected: false,
  sensitiveDataTypes: [] as string[],
  indicators: [],
  explanation: "",
  detectorVersion: "test",
};

const request = {
  agent: {
    slug: "agent-1",
    status: "ACTIVE" as const,
    allowedTools: ["docs.search", "payments.submit"],
    deniedTools: ["email.send"],
    allowedResources: ["/kb/public"],
    permissions: { deniedResources: ["/kb/public/drafts"] },
  },
  sessionId: "session-1",
  toolName: "docs.search",
  actionType: "read" as const,
  resource: { target: "/kb/public" },
  detection: analysis,
  policy: { reviewThreshold: 60, blockThreshold: 80, rules: null },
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

test("evaluatePolicy delegates to the shared policy package", () => {
  const rule = (overrides: Partial<Parameters<typeof evaluatePolicy>[0]>) =>
    evaluatePolicy({ ...request, ...overrides }).policyId;

  assert.equal(rule({}), "POL-ALLOW-001");
  assert.equal(rule({ detection: { available: false, status: "unavailable" } }), "POL-DET-UNAVAIL-001");
  assert.equal(rule({ toolName: "email.send" }), "POL-TOOL-DENY-001");
  assert.equal(rule({ toolName: "file.read" }), "POL-TOOL-ALLOW-001");
  assert.equal(rule({ resource: { target: "/etc/passwd" } }), "POL-RES-ALLOW-001");
  assert.equal(rule({ resource: { target: "/kb/public/drafts/a" } }), "POL-RES-DENY-001");
  assert.equal(rule({ resource: {} }), "POL-RES-ALLOW-001");
  assert.equal(rule({ detection: { ...analysis, riskScore: 60 } }), "POL-RISK-APR-001");
  assert.equal(rule({ detection: { ...analysis, riskScore: 80 } }), "POL-RISK-BLOCK-001");
  assert.equal(rule({ toolName: "payments.submit" }), "POL-APR-TOOL-001");
  assert.equal(rule({ toolName: "payments.submit", approved: true }), "POL-ALLOW-001");
});

test("evaluatePolicy blocks inactive agents and agents with no grants", () => {
  const paused = evaluatePolicy({ ...request, agent: { ...request.agent, status: "PAUSED" } });
  assert.equal(paused.policyId, "POL-AGENT-001");
  const empty = evaluatePolicy({ ...request, agent: { ...request.agent, allowedTools: [] } });
  assert.equal(empty.decision, "BLOCK");
});

test("resources come from the arguments that will execute", () => {
  const target = (tool: string, args: Record<string, unknown>) =>
    findTool(tool)?.resource(args).target;
  assert.equal(target("file.read", { path: "/etc/passwd" }), "/etc/passwd");
  assert.equal(target("email.send", { to: "A@Corp.example" }), "email/corp.example/a");
  assert.equal(target("email.send", { to: "a@b@c" }), undefined);
  assert.equal(target("web.fetch", { url: "https://a.example/x/../y?q=1" }), "https://a.example/y");
  assert.equal(target("web.fetch", { url: "https://good.example@evil.example/" }), undefined);
  assert.equal(target("web.fetch", { url: "file:///etc/passwd" }), undefined);
  assert.equal(findTool("read_file")?.name, "file.read");
  assert.equal(findTool("shell.exec"), undefined);
});

test("redact masks secrets by value and by key, and keeps the rest", () => {
  const now = new Date();
  assert.deepEqual(
    redact({
      body: "API_KEY=SIMULATED_API_KEY_9981 ok",
      nested: [{ password: "hunter2" }],
      card: "4111 1111 1111 1111",
      amount: 1250,
      now,
    }),
    {
      body: "API_KEY=[redacted] ok",
      nested: [{ password: "[redacted]" }],
      card: "[redacted]",
      amount: 1250,
      now,
    },
  );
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

test("GET /api/gateway/tools discovers all 7 tools from built mock-mcp-server", async () => {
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
        "fetch_url",
        "list_files",
        "read_email",
        "read_file",
        "search_documents",
        "send_email",
        "submit_payment",
      ],
    );
  });
});

