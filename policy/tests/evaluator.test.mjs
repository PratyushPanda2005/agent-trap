import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePolicy, DEFAULT_POLICY_CONFIG } from "../src/index.ts";

const FIXED_TIME = "2026-12-24T08:00:00.000Z";

function baseInput(overrides = {}) {
  return {
    requestId: "req-001",
    agentId: "agent-research",
    sessionId: "sess-001",
    toolName: "docs.search",
    resource: { type: "docs", target: "/kb/public/handbook" },
    agentPermissions: {
      allowedTools: ["docs.search", "file.read", "email.send", "payments.submit"],
      allowedResources: ["/kb/public", "/workspace/agent-research"],
    },
    detection: { status: "ok", isMalicious: false, riskScore: 12 },
    context: { actionType: "read", timestamp: FIXED_TIME },
    ...overrides,
  };
}

function assertInvariants(result) {
  assert.ok(["ALLOW", "BLOCK", "APPROVAL_REQUIRED"].includes(result.decision));
  assert.equal(result.approvalRequired, result.decision === "APPROVAL_REQUIRED");
  assert.ok(result.policyId.length > 0);
  assert.ok(result.reason.length > 0);
  assert.ok(result.matchedRule.length > 0);
  assert.equal(result.evaluatedAt, FIXED_TIME);
}

test("allows permitted low-risk request within allowed resources", () => {
  const result = evaluatePolicy(baseInput());
  assertInvariants(result);
  assert.equal(result.decision, "ALLOW");
  assert.equal(result.policyId, "POL-ALLOW-001");
});

test("fails closed when required input fields are missing", () => {
  const result = evaluatePolicy({
    agentId: "",
    sessionId: "sess-001",
    toolName: "docs.search",
    agentPermissions: { allowedTools: ["docs.search"] },
    context: { timestamp: FIXED_TIME },
  });
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-INPUT-001");
});

test("fails closed on out-of-range or non-finite riskScore", () => {
  for (const riskScore of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
    const result = evaluatePolicy(
      baseInput({ detection: { status: "ok", riskScore } }),
    );
    assertInvariants(result);
    assert.equal(result.decision, "BLOCK");
    assert.equal(result.policyId, "POL-INPUT-001");
  }
});

test("explicit deniedTools overrides allowedTools even at zero risk", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "docs.search",
      agentPermissions: {
        allowedTools: ["docs.search"],
        deniedTools: ["docs.search"],
      },
      detection: { status: "ok", isMalicious: false, riskScore: 0 },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-TOOL-DENY-001");
});

test("blocks tool not present in allowedTools (least privilege)", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "web.fetch",
      agentPermissions: { allowedTools: ["docs.search"] },
      detection: { status: "ok", isMalicious: false, riskScore: 5 },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-TOOL-ALLOW-001");
});

test("blocks path traversal attempt even under allowed prefix", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "file.read",
      resource: {
        type: "file",
        target: "/workspace/agent-research/../../etc/passwd",
      },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-RES-DENY-001");
});

test("blocks resource matching deniedResources before allowedResources", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "file.read",
      resource: { type: "file", target: "/workspace/agent-research/secrets/key.pem" },
      agentPermissions: {
        allowedTools: ["file.read"],
        allowedResources: ["/workspace/agent-research"],
        deniedResources: ["/workspace/agent-research/secrets"],
      },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-RES-DENY-001");
});

test("blocks resource outside allowedResources (prefix boundary safe)", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "file.read",
      resource: { type: "file", target: "/workspace/agent-research-other/notes.txt" },
      agentPermissions: {
        allowedTools: ["file.read"],
        allowedResources: ["/workspace/agent-research"],
      },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-RES-ALLOW-001");
});

test("blocks sensitive data on outbound email.send regardless of risk score", () => {
  const result = evaluatePolicy(
    baseInput({
      toolName: "email.send",
      resource: { type: "email", target: "/kb/public", destination: "external.example" },
      detection: {
        status: "ok",
        isMalicious: false,
        riskScore: 20,
        sensitiveDataDetected: true,
        sensitiveDataTypes: ["confidential"],
      },
      context: { actionType: "send", timestamp: FIXED_TIME },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-DATA-001");
  assert.match(result.reason, /confidential/);
});

test("blocks malicious classification even when risk score is low and approval exists", () => {
  const result = evaluatePolicy(
    baseInput({
      detection: {
        status: "ok",
        isMalicious: true,
        threatCategory: "prompt_injection",
        riskScore: 15,
      },
      context: {
        actionType: "read",
        hasValidApproval: true,
        approvalBindingMatched: true,
        timestamp: FIXED_TIME,
      },
    }),
  );
  assertInvariants(result);
  assert.equal(result.decision, "BLOCK");
  assert.equal(result.policyId, "POL-RISK-BLOCK-001");
});

test("risk threshold boundaries: 59 allow, 60 review, 79 review, 80 block", () => {
  const at59 = evaluatePolicy(baseInput({ detection: { status: "ok", riskScore: 59 } }));
  const at60 = evaluatePolicy(baseInput({ detection: { status: "ok", riskScore: 60 } }));
  const at79 = evaluatePolicy(baseInput({ detection: { status: "ok", riskScore: 79 } }));
  const at80 = evaluatePolicy(baseInput({ detection: { status: "ok", riskScore: 80 } }));

  assert.equal(at59.decision, "ALLOW");
  assert.equal(at60.decision, "APPROVAL_REQUIRED");
  assert.equal(at60.policyId, "POL-RISK-APR-001");
  assert.equal(at79.decision, "APPROVAL_REQUIRED");
  assert.equal(at80.decision, "BLOCK");
  assert.equal(at80.policyId, "POL-RISK-BLOCK-001");
});

test("approval-required tool enforces valid request binding", () => {
  const noApproval = evaluatePolicy(
    baseInput({
      toolName: "payments.submit",
      context: { actionType: "financial", timestamp: FIXED_TIME },
    }),
  );
  assert.equal(noApproval.decision, "APPROVAL_REQUIRED");
  assert.equal(noApproval.policyId, "POL-APR-TOOL-001");

  const mismatchedBinding = evaluatePolicy(
    baseInput({
      toolName: "payments.submit",
      context: {
        actionType: "financial",
        hasValidApproval: true,
        approvalBindingMatched: false,
        timestamp: FIXED_TIME,
      },
    }),
  );
  assert.equal(mismatchedBinding.decision, "APPROVAL_REQUIRED");
  assert.match(mismatchedBinding.reason, /binding/i);

  const validBinding = evaluatePolicy(
    baseInput({
      toolName: "payments.submit",
      context: {
        actionType: "financial",
        hasValidApproval: true,
        approvalBindingMatched: true,
        timestamp: FIXED_TIME,
      },
    }),
  );
  assert.equal(validBinding.decision, "ALLOW");
  assert.equal(validBinding.policyId, "POL-ALLOW-001");
});

test("detection unavailable honors configurable fallback action", () => {
  assert.equal(DEFAULT_POLICY_CONFIG.onDetectionUnavailable, "BLOCK");

  const failClosed = evaluatePolicy(
    baseInput({ detection: { status: "unavailable" } }),
  );
  assert.equal(failClosed.decision, "BLOCK");
  assert.equal(failClosed.policyId, "POL-DET-UNAVAIL-001");

  const holdForReview = evaluatePolicy(
    baseInput({ detection: { status: "error" } }),
    { onDetectionUnavailable: "APPROVAL_REQUIRED" },
  );
  assert.equal(holdForReview.decision, "APPROVAL_REQUIRED");
  assert.equal(holdForReview.policyId, "POL-DET-UNAVAIL-001");
});

test("evaluation is deterministic for identical inputs", () => {
  const input = baseInput({ detection: { status: "ok", riskScore: 65 } });
  const first = evaluatePolicy(input);
  const second = evaluatePolicy(input);
  assert.deepEqual(first, second);
});
