import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../src/app";
import { deriveSeverity, evaluateThresholds } from "../src/services/events.service";
import { buildPaginationMeta, getPaginationOffsets } from "../src/utils/pagination";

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

test("deriveSeverity maps risk scores to expected severity levels", () => {
  assert.equal(deriveSeverity(96), "CRITICAL");
  assert.equal(deriveSeverity(90), "CRITICAL");
  assert.equal(deriveSeverity(84), "HIGH");
  assert.equal(deriveSeverity(80), "HIGH");
  assert.equal(deriveSeverity(68), "MEDIUM");
  assert.equal(deriveSeverity(50), "MEDIUM");
  assert.equal(deriveSeverity(12), "LOW");
});

test("evaluateThresholds respects inclusive review and block boundaries", () => {
  assert.equal(evaluateThresholds(80, 60, 80), "BLOCKED");
  assert.equal(evaluateThresholds(68, 60, 80), "REVIEW");
  assert.equal(evaluateThresholds(60, 60, 80), "REVIEW");
  assert.equal(evaluateThresholds(59, 60, 80), "ALLOWED");
  assert.equal(evaluateThresholds(68, 69, 80), "ALLOWED");
});

test("pagination helpers compute offsets and total pages", () => {
  assert.deepEqual(getPaginationOffsets(1, 24), { skip: 0, take: 24 });
  assert.deepEqual(getPaginationOffsets(3, 10), { skip: 20, take: 10 });
  assert.deepEqual(buildPaginationMeta(2, 24, 50), {
    page: 2,
    limit: 24,
    total: 50,
    totalPages: 3,
  });
  assert.equal(buildPaginationMeta(1, 24, 0).totalPages, 1);
});

test("POST /api/agents rejects invalid slug with 400 VALIDATION_ERROR", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/agents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test Agent", slug: "Invalid Slug!" }),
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

test("POST /api/policies rejects reviewThreshold >= blockThreshold", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/policies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Invalid Policy",
        reviewThreshold: 80,
        blockThreshold: 80,
      }),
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

test("POST /api/approvals/:id/decision rejects invalid decision value", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/approvals/sample-id/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "MAYBE" }),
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

test("GET /api/analytics/dashboard rejects out-of-range hours", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/analytics/dashboard?hours=999`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });
});

