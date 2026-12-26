import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { analyzeToolCall } from "../src/services/detection.service";
import {
  evaluatePolicy,
  registerPolicyEvaluator,
} from "../src/services/policy-engine.service";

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
        id: "agent-1",
        status: "ACTIVE",
        allowedTools: [],
        deniedTools: [],
        allowedResources: [],
      },
      toolName: "list_files",
      arguments: {},
      detection,
    });
    assert.equal(decision.decision, "BLOCK");
  } finally {
    env.DETECTION_MODE = prevMode;
  }
});

test("external policy evaluator errors propagate cleanly without silent allow", async () => {
  registerPolicyEvaluator(() => {
    throw new Error("Simulated policy engine failure");
  });

  try {
    await assert.rejects(
      () =>
        evaluatePolicy({
          agent: {
            id: "agent-1",
            status: "ACTIVE",
            allowedTools: [],
            deniedTools: [],
            allowedResources: [],
          },
          toolName: "docs.search",
          arguments: {},
          detection: { available: true, riskScore: 10 },
        }),
      /Simulated policy engine failure/,
    );
  } finally {
    registerPolicyEvaluator(null as unknown as Parameters<typeof registerPolicyEvaluator>[0]);
  }
});

