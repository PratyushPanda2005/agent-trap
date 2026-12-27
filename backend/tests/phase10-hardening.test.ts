import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { clerk, type Person } from "../src/services/clerk.service";
import { analyzeToolCall } from "../src/services/detection.service";
import { evaluatePolicy } from "../src/services/policy-engine.service";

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

test("malformed JSON payload returns structured 400 INVALID_JSON", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/gateway/intercept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ invalid-json",
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "INVALID_JSON");
  });
});

test("API key auth protects /api/* when API_KEY is set while keeping /api/health public", async () => {
  const prevKey = env.API_KEY;
  env.API_KEY = "test-secret-key-123";

  try {
    await withServer(async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);

      const unauthRes = await fetch(`${baseUrl}/api/policies`);
      assert.equal(unauthRes.status, 401);
      const unauthJson = (await unauthRes.json()) as {
        error: { code: string };
      };
      assert.equal(unauthJson.error.code, "UNAUTHORIZED");

      const badKeyRes = await fetch(`${baseUrl}/api/policies`, {
        headers: { "x-api-key": "wrong-key" },
      });
      assert.equal(badKeyRes.status, 401);
    });
  } finally {
    env.API_KEY = prevKey;
  }
});

test("detection failure + policy evaluation fails closed with BLOCK", async () => {
  const prevMode = env.DETECTION_MODE;
  env.DETECTION_MODE = "unavailable";

  try {
    const detection = await analyzeToolCall({
      request_id: "req-hardening-1",
      agent_id: "research-agent",
      session_id: null,
      stage: "pre_execution",
      tool_name: "list_files",
      arguments: {},
      resource: null,
      untrusted_content: null,
    });
    assert.equal(detection.available, false);

    const decision = await evaluatePolicy({
      agent: {
        slug: "agent-1",
        status: "ACTIVE",
        allowedTools: ["file.list"],
        deniedTools: [],
        allowedResources: ["/workspace/docs"],
        permissions: null,
      },
      sessionId: "session-1",
      toolName: "file.list",
      actionType: "read",
      resource: { target: "/workspace/docs" },
      detection,
      policy: null,
    });
    assert.equal(decision.decision, "BLOCK");
    assert.equal(decision.policyId, "POL-DET-UNAVAIL-001");
  } finally {
    env.DETECTION_MODE = prevMode;
  }
});

test("an agent key submits its own calls and nothing else", async () => {
  const previous = { api: env.API_KEY, agents: env.AGENT_KEYS };
  env.API_KEY = "console-key-123";
  env.AGENT_KEYS = { "research-agent": "agent-key-123" };
  const agent = { "x-api-key": "agent-key-123", "Content-Type": "application/json" };
  try {
    await withServer(async (baseUrl) => {
      const status = async (path: string, init: RequestInit = {}) =>
        (await fetch(baseUrl + path, { headers: agent, ...init })).status;

      assert.equal(await status("/api/policies"), 403);
      assert.equal(await status("/api/events", { method: "POST", body: "{}" }), 403);
      assert.equal(
        await status("/api/approvals/any/decision", {
          method: "POST",
          body: JSON.stringify({ decision: "APPROVED" }),
        }),
        403,
      );
      assert.equal(await status("/api/gateway/approvals/any/execute", { method: "POST", body: "{}" }), 403);
      // Reaches validation, so the key was accepted for this route.
      assert.equal(await status("/api/gateway/intercept", { method: "POST", body: "{}" }), 400);

      const mcp = (key?: string) =>
        fetch(`${baseUrl}/mcp`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(key ? { "x-api-key": key } : {}) },
          body: "{}",
        });
      assert.equal((await mcp()).status, 401);
      assert.equal((await mcp("console-key-123")).status, 401);
    });
  } finally {
    env.API_KEY = previous.api;
    env.AGENT_KEYS = previous.agents;
  }
});

test("Clerk accounts need a role, and reviewers cannot administer", async () => {
  const original = { ...clerk };
  const people: Record<string, Person> = {
    "admin-token": { email: "admin@example.com", role: "admin" },
    "reviewer-token": { email: "reviewer@example.com", role: "reviewer" },
    "stranger-token": { email: "stranger@example.com", role: null },
  };
  clerk.verifyUserId = async (token) => (people[token] ? token : null);
  clerk.loadPerson = async (id) => people[id];
  env.CLERK_SECRET_KEY = "sk_test_placeholder";
  env.API_KEY = "shared-key-123";
  try {
    await withServer(async (baseUrl) => {
      const send = async (token: string, method: string, path: string) => {
        const res = await fetch(`${baseUrl}/api${path}`, {
          method,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: method === "GET" ? undefined : "{}",
        });
        const body = (await res.json()) as { error?: { code: string } };
        return `${res.status} ${body.error?.code ?? ""}`.trim();
      };
      assert.equal(await send("forged", "GET", "/simulator/scenarios"), "401 UNAUTHORIZED");
      assert.equal(await send("shared-key-123", "GET", "/simulator/scenarios"), "401 UNAUTHORIZED");
      assert.equal(await send("stranger-token", "GET", "/simulator/scenarios"), "403 NO_ACCESS");
      assert.equal(await send("reviewer-token", "GET", "/simulator/scenarios"), "200");
      assert.equal(await send("reviewer-token", "POST", "/policies"), "403 FORBIDDEN");
      assert.equal(await send("reviewer-token", "POST", "/simulator/run-all"), "403 FORBIDDEN");
      assert.equal(await send("reviewer-token", "POST", "/gateway/intercept"), "403 FORBIDDEN");
      // Reaches validation, so the role was accepted.
      assert.equal(await send("reviewer-token", "POST", "/approvals/any/decision"), "400 VALIDATION_ERROR");
      assert.equal(await send("admin-token", "POST", "/policies"), "400 VALIDATION_ERROR");
      clerk.loadPerson = async () => {
        throw new Error("offline");
      };
      assert.equal(await send("admin-token", "GET", "/simulator/scenarios"), "503 AUTH_UNAVAILABLE");
    });
  } finally {
    Object.assign(clerk, original);
    env.CLERK_SECRET_KEY = undefined;
    env.API_KEY = undefined;
  }
});
