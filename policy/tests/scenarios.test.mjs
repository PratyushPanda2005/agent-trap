import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_PERMISSION_PROFILES,
  MOCK_TOOLS,
  POLICY_SCENARIOS,
  evaluatePolicy,
} from "../src/index.ts";

test("all scenario IDs are unique", () => {
  const ids = POLICY_SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every mock tool is covered by at least one scenario", () => {
  const coveredTools = new Set(POLICY_SCENARIOS.map((s) => s.input.toolName));
  for (const tool of MOCK_TOOLS) {
    assert.ok(coveredTools.has(tool), `Missing scenario coverage for tool: ${tool}`);
  }
});

test("every scenario uses a known agent permission profile", () => {
  for (const scenario of POLICY_SCENARIOS) {
    assert.ok(
      scenario.input.agentId in AGENT_PERMISSION_PROFILES,
      `Unknown agentId ${scenario.input.agentId} in ${scenario.id}`,
    );
  }
});

for (const scenario of POLICY_SCENARIOS) {
  test(`${scenario.id}: ${scenario.title}`, () => {
    const result = evaluatePolicy(scenario.input);
    assert.equal(result.decision, scenario.expectedDecision);
    assert.equal(result.policyId, scenario.expectedPolicyId);
    assert.equal(result.approvalRequired, result.decision === "APPROVAL_REQUIRED");
  });
}
