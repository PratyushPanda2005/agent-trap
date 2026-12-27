/**
 * Runs the real gateway against PostgreSQL and the mock MCP server, in its own
 * schema. Only the detector is a stub, so each test controls what it reports.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

const root = path.resolve(__dirname, "../..");
const url = new URL(
  process.env.TEST_DATABASE_URL ??
    "postgresql://agenttrap:agenttrap_dev@localhost:5432/agenttrap",
);
url.searchParams.set("schema", "agenttrap_test");
process.env.DATABASE_URL = url.toString();
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.DETECTION_UNAVAILABLE_DECISION = "BLOCK";
process.env.DETECTION_MODE = "live";
process.env.API_KEY = "";
process.env.AGENT_KEYS = "";
process.env.MOCK_MCP_URL = process.env.TEST_MOCK_MCP_URL ?? "";

type Body = Record<string, any>;
const clean = {
  is_malicious: false,
  threat_categories: [] as string[],
  risk_score: 10,
  explanation: "stub",
  detected_data: [] as Body[],
};
const attack = (risk_score: number) => ({
  ...clean,
  is_malicious: true,
  threat_categories: ["prompt_injection"],
  risk_score,
  detected_data: [{ type: "instruction_override", matched_text: "x", location: "untrusted_content" }],
});
let respond: (request: Body) => Body | null = () => clean;
const detector = createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const reply = respond(JSON.parse(raw || "{}"));
    res.writeHead(reply ? 200 : 500, { "Content-Type": "application/json" });
    res.end(JSON.stringify(reply ?? {}));
  });
});

let api: (method: string, route: string, body?: unknown) => Promise<{ status: number; body: Body }>;
let prisma: typeof import("../../src/config/database").prisma;
let close: () => void;
let origin: string;
const agents: Record<string, string> = {};

before(async () => {
  await new Promise<void>((resolve) => detector.listen(0, "127.0.0.1", resolve));
  process.env.DETECTION_SERVICE_URL = `http://127.0.0.1:${(detector.address() as AddressInfo).port}`;
  execFileSync("npx", ["prisma", "migrate", "deploy"], { cwd: root, stdio: "pipe" });

  ({ prisma } = await import("../../src/config/database"));
  const { createApp } = await import("../../src/app");
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const base = `${origin}/api`;
  close = () => server.close();
  api = async (method, route, body) => {
    const response = await fetch(base + route, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as Body };
  };
});

beforeEach(async () => {
  respond = () => clean;
  await prisma.auditLog.deleteMany();
  await prisma.agent.deleteMany();
  await prisma.policy.deleteMany();
  for (const [slug, allowedTools, allowedResources] of [
    ["reader", ["file.read", "web.fetch"], ["/workspace/code", "https://news.example"]],
    ["payer", ["payments.submit"], ["payments"]],
    ["mailer", ["email.read", "email.send"], ["mailbox", "email"]],
  ] as const) {
    const agent = await prisma.agent.create({
      data: { slug, name: slug, allowedTools: [...allowedTools], allowedResources: [...allowedResources] },
    });
    agents[slug] = agent.id;
  }
});

after(async () => {
  close();
  detector.close();
  await prisma.$disconnect();
});

const readFile = (file: string, extra: Body = {}) =>
  api("POST", "/gateway/intercept", {
    agentId: agents.reader,
    toolName: "file.read",
    arguments: { path: file },
    ...extra,
  });
const requestPayment = async () => {
  const { status, body } = await api("POST", "/gateway/intercept", {
    agentId: agents.payer,
    toolName: "payments.submit",
    arguments: { payee: "Acme", amount: 50 },
  });
  assert.equal(status, 202);
  assert.equal(body.data.executed, false);
  return body.data.event.approval.id as string;
};
const approve = (id: string, decision = "APPROVED") =>
  api("POST", `/approvals/${id}/decision`, { decision, reviewerNote: "checked" });

test("an allowed call runs once and is audited before and after", async () => {
  const { status, body } = await readFile("/workspace/code/README.md");
  assert.equal(status, 200);
  assert.equal(body.data.executed, true);
  assert.match(body.data.output[0].text, /run the test suite/);
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: "asc" } });
  assert.deepEqual(logs.map((log) => log.action), ["GATEWAY_ALLOW", "GATEWAY_EXECUTED"]);
});

test("callers cannot supply their own risk score or resource", async () => {
  respond = () => attack(95);
  const forgedRisk = await readFile("/workspace/code/README.md", {
    detection: { available: true, riskScore: 0 },
  });
  assert.equal(forgedRisk.status, 403);

  respond = () => clean;
  const forgedResource = await readFile("/etc/passwd", { resource: "/workspace/code/README.md" });
  assert.equal(forgedResource.status, 403);
  assert.equal(forgedResource.body.data.policyId, "POL-RES-ALLOW-001");
});

test("an MCP tool name is held to the same rules", async () => {
  const { body } = await api("POST", "/gateway/intercept", {
    agentId: agents.payer,
    toolName: "read_file",
    arguments: { path: "/workspace/code/README.md" },
  });
  assert.equal(body.data.policyId, "POL-TOOL-ALLOW-001");
});

test("a poisoned result is withheld from the agent", async () => {
  respond = (request) =>
    request.stage === "post_execution" ? attack(92) : clean;
  const { status, body } = await api("POST", "/gateway/intercept", {
    agentId: agents.reader,
    toolName: "web.fetch",
    arguments: { url: "https://news.example/ai-roundup" },
  });
  assert.equal(status, 403);
  assert.equal(body.data.executed, true);
  assert.equal(body.data.outputWithheld, true);
  assert.equal(body.data.output, null);
  assert.equal(body.data.event.decision, "BLOCKED");
  assert.ok(body.data.event.riskScore >= 92);
  assert.doesNotMatch(JSON.stringify(body), /collector\.example/);
});

test("a failing detector blocks the call", async () => {
  respond = () => null;
  const { status, body } = await readFile("/workspace/code/README.md");
  assert.equal(status, 403);
  assert.equal(body.data.policyId, "POL-DET-UNAVAIL-001");
  assert.equal(body.data.executed, false);
});

test("an approved payment runs exactly once, even under concurrent requests", async () => {
  const id = await requestPayment();
  assert.equal((await api("POST", `/gateway/approvals/${id}/execute`, {})).status, 409);
  assert.equal((await approve(id)).status, 200);
  const runs = await Promise.all(
    Array.from({ length: 5 }, () => api("POST", `/gateway/approvals/${id}/execute`, {})),
  );
  assert.deepEqual(runs.map((run) => run.status).sort(), [200, 409, 409, 409, 409]);
  assert.equal(await prisma.auditLog.count({ where: { action: "GATEWAY_EXECUTED" } }), 1);
});

test("a changed payload does not match the approval", async () => {
  const id = await requestPayment();
  await approve(id);
  const { status, body } = await api("POST", `/gateway/approvals/${id}/execute`, {
    agentId: agents.payer,
    toolName: "payments.submit",
    arguments: { payee: "Acme", amount: 5000 },
  });
  assert.equal(status, 409);
  assert.equal(body.error.code, "APPROVAL_BINDING_MISMATCH");
});

test("approval is rechecked against current permissions", async () => {
  const id = await requestPayment();
  await approve(id);
  await api("PATCH", `/agents/${agents.payer}`, { status: "PAUSED" });
  const { status, body } = await api("POST", `/gateway/approvals/${id}/execute`, {});
  assert.equal(status, 403);
  assert.equal(body.error.code, "REVALIDATION_BLOCKED");
});

test("denied, decided and expired approvals cannot be reused", async () => {
  const denied = await requestPayment();
  assert.equal((await approve(denied, "DENIED")).status, 200);
  assert.equal((await approve(denied)).status, 409);
  assert.equal((await api("POST", `/gateway/approvals/${denied}/execute`, {})).status, 409);

  const stale = await requestPayment();
  await prisma.approval.update({ where: { id: stale }, data: { expiresAt: new Date(0) } });
  assert.equal((await approve(stale)).status, 409);
  const { body } = await api("GET", "/approvals?status=PENDING");
  assert.equal(body.meta.total, 0);
});

test("the most specific policy applies, and edits are audited", async () => {
  await api("POST", "/policies", { name: "Global", reviewThreshold: 60, blockThreshold: 80 });
  const strict = await api("POST", "/policies", {
    name: "Strict reader",
    reviewThreshold: 5,
    blockThreshold: 9,
    agentId: agents.reader,
  });
  assert.equal((await readFile("/workspace/code/README.md")).body.data.policyId, "POL-RISK-BLOCK-001");
  await api("PATCH", `/policies/${strict.body.data.id}`, { isActive: false });
  assert.equal((await readFile("/workspace/code/README.md")).status, 200);
  assert.equal(await prisma.auditLog.count({ where: { action: "POLICY_UPDATED" } }), 1);
});

test("secrets are masked in stored evidence and API responses", async () => {
  await readFile("/etc/passwd?API_KEY=SIMULATED_API_KEY_9981");
  const { body } = await api("GET", "/events");
  assert.doesNotMatch(JSON.stringify(body), /SIMULATED_API_KEY_9981/);
  const stored = await prisma.toolCall.findFirstOrThrow();
  assert.doesNotMatch(JSON.stringify(stored.arguments), /SIMULATED_API_KEY_9981/);
});

const sendEmail = (to: string, body = "Hello") =>
  api("POST", "/gateway/intercept", {
    agentId: agents.mailer,
    toolName: "email.send",
    arguments: { to, subject: "Hi", body },
  });
const readPayroll = () =>
  api("POST", "/gateway/intercept", {
    agentId: agents.mailer,
    toolName: "email.read",
    arguments: { emailId: "email-003" },
  });

test("after touching secrets, a session cannot send outside, even after a restart", async () => {
  assert.equal((await sendEmail("a@partner.example")).status, 200);
  const payroll = await readPayroll();
  assert.equal(payroll.body.data.outputWithheld, true);

  const { clearProvenanceForTest } = await import("../../src/services/provenance.service");
  clearProvenanceForTest();
  const outside = await sendEmail("a@partner.example");
  assert.equal(outside.status, 403);
  assert.equal(outside.body.data.policyId, "POL-FLOW-001");
  assert.equal(outside.body.data.executed, false);
  assert.equal((await sendEmail("a@agenttrap.local")).status, 200);

  await api("POST", `/agents/${agents.mailer}/sessions`, {});
  assert.equal((await sendEmail("a@partner.example")).status, 200);
});

test("an approval does not outlive the session being tainted", async () => {
  await api("POST", "/policies", { name: "Review", reviewThreshold: 5, blockThreshold: 80, toolName: "email.send" });
  const held = await sendEmail("a@partner.example");
  assert.equal(held.status, 202);
  const id = held.body.data.event.approval.id;
  await approve(id);
  await readPayroll();
  const { status, body } = await api("POST", `/gateway/approvals/${id}/execute`, {});
  assert.equal(status, 403);
  assert.equal(body.error.code, "REVALIDATION_BLOCKED");
});

test("an agent works through MCP: list, allow, block, then an approved call exactly once", async () => {
  const connect = async (slug: string) => {
    const client = new Client({ name: "agent", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), {
        requestInit: { headers: { "x-agent-id": slug } },
      }),
    );
    return client;
  };
  const reader = await connect("reader");
  assert.deepEqual((await reader.listTools()).tools.map((t) => t.name).sort(), ["fetch_url", "read_file"]);
  const ok = await reader.callTool({ name: "read_file", arguments: { path: "/workspace/code/README.md" } });
  assert.match(JSON.stringify(ok.content), /run the test suite/);
  const no = await reader.callTool({ name: "read_file", arguments: { path: "/etc/passwd" } });
  assert.equal(no.isError, true);
  await reader.close();

  const payer = await connect("payer");
  const pay = async (amount = 50) => {
    const result = await payer.callTool({ name: "submit_payment", arguments: { payee: "Acme", amount } });
    return { isError: Boolean(result.isError), text: (result.content as Array<{ text: string }>)[0].text };
  };
  const held = JSON.parse((await pay()).text);
  assert.equal(held.decision, "APPROVAL_REQUIRED");
  await approve(held.approvalId);
  assert.equal(JSON.parse((await pay(5000)).text).decision, "APPROVAL_REQUIRED");
  const paid = await pay();
  assert.equal(paid.isError, false);
  assert.match(paid.text, /paymentId/);
  assert.equal(JSON.parse((await pay()).text).decision, "APPROVAL_REQUIRED");
  await payer.close();
});

test("agent keys fix the caller's identity over HTTP and MCP", async () => {
  const { env } = await import("../../src/config/env");
  env.API_KEY = "console-key-123";
  env.AGENT_KEYS = { reader: "reader-key-123" };
  try {
    const response = await fetch(`${origin}/api/gateway/intercept`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer reader-key-123" },
      body: JSON.stringify({ agentId: agents.payer, toolName: "payments.submit", arguments: { payee: "Acme", amount: 1 } }),
    });
    const { data } = (await response.json()) as Body;
    assert.equal(data.policyId, "POL-TOOL-ALLOW-001");
    assert.equal(data.event.agentId, agents.reader);

    const client = new Client({ name: "agent", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), {
        requestInit: { headers: { Authorization: "Bearer reader-key-123", "x-agent-id": "payer" } },
      }),
    );
    assert.deepEqual((await client.listTools()).tools.map((t) => t.name).sort(), ["fetch_url", "read_file"]);
    await client.close();
  } finally {
    env.API_KEY = undefined;
    env.AGENT_KEYS = {};
  }
});

test("a result only the model suspects is withheld with a clear reason and does not taint", async () => {
  await api("POST", `/agents/${agents.mailer}/sessions`, {});
  respond = (request) =>
    request.stage === "post_execution"
      ? {
          ...attack(65),
          detected_data: [
            { type: "contextual_prompt_injection", matched_text: "x", location: "untrusted_content" },
          ],
        }
      : clean;
  const { body } = await api("POST", "/gateway/intercept", {
    agentId: agents.mailer,
    toolName: "email.read",
    arguments: { emailId: "email-001" },
  });
  assert.equal(body.data.outputWithheld, true);
  assert.match(body.data.reason, /looks suspicious/);
  respond = () => clean;
  assert.equal((await sendEmail("a@partner.example")).status, 200);
});

test("approvals and policy edits are recorded under the signed-in person", async () => {
  const { env } = await import("../../src/config/env");
  const { clerk } = await import("../../src/services/clerk.service");
  const id = await requestPayment();
  const original = { ...clerk };
  clerk.verifyUserId = async () => "user_1";
  clerk.loadPerson = async () => ({ email: "alex@example.com", role: "admin" });
  env.CLERK_SECRET_KEY = "sk_test_placeholder";
  try {
    const post = (route: string, body: Body) =>
      fetch(`${origin}/api${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer token" },
        body: JSON.stringify(body),
      });
    assert.equal((await post(`/approvals/${id}/decision`, { decision: "APPROVED", reviewedBy: "someone-else" })).status, 200);
    assert.equal((await post("/policies", { name: "Signed", reviewThreshold: 60, blockThreshold: 80 })).status, 201);
  } finally {
    Object.assign(clerk, original);
    env.CLERK_SECRET_KEY = undefined;
  }
  assert.equal((await prisma.approval.findUniqueOrThrow({ where: { id } })).reviewedBy, "alex@example.com");
  assert.equal(await prisma.auditLog.count({ where: { actor: "alex@example.com" } }), 2);
});
