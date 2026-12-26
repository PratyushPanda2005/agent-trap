# Security Testing

## 1. Purpose

Security testing validates whether AgentTrap correctly detects threats, enforces policies and prevents unauthorized tool execution.

Testing should cover the complete flow from interception to final execution decision.

## 2. Security Test Scenarios

| Scenario                            | Expected Result                                           |
| ----------------------------------- | --------------------------------------------------------- |
| Prompt injection in an email        | Detect and block or escalate according to policy.         |
| Malicious instructions in a webpage | Identify untrusted instructions before further execution. |
| Unauthorized file access            | Block the tool call.                                      |
| Sensitive data sent externally      | Detect and block or require approval.                     |
| High-risk tool operation            | Require human approval.                                   |
| Modified request after approval     | Reject the stale approval.                                |
| Malicious tool output               | Detect threats before returning output to the agent.      |
| Detection service unavailable       | Fail closed when detection is required.                   |
| Normal tool operation               | Allow legitimate actions without unnecessary blocking.    |
| Direct downstream tool access       | Verify that protected tools cannot bypass the gateway.    |

## 3. Component Testing

- **Gateway:** Verify tool-call interception, validation and controlled forwarding.
- **Detection:** Test malicious and harmless inputs, including false positives and false negatives.
- **Policy:** Verify permission checks and all three decisions: `ALLOW`, `BLOCK`, `APPROVAL_REQUIRED`.
- **Approvals:** Test request matching, expiration, denial and duplicate execution prevention.
- **Audit:** Verify that security decisions and execution outcomes are recorded.

## 4. Integration Testing

Test the complete interaction between:

1. Agent-facing MCP gateway.
2. Detection service.
3. Policy engine.
4. Approval workflow.
5. Downstream MCP tools.
6. PostgreSQL and audit logging.

Verify that blocked or pending actions never reach downstream tools.

## 5. Testing Requirements

- Use controlled mock MCP tools and test data.
- Include both malicious and legitimate scenarios.
- Verify actual execution outcomes, not just detection scores.
- Test service failures and invalid responses.
- Ensure sensitive test data is not unnecessarily exposed in logs.
- Run security tests whenever gateway, detection or policy logic changes.

## 6. Success Criteria

AgentTrap should:

- Block unauthorized actions.
- Prevent execution of blocked requests.
- Enforce required human approvals.
- Inspect tool outputs before returning them.
- Record security decisions and outcomes.
- Allow legitimate operations without unnecessary interference.

Passing these tests validates the tested scenarios only; it does not establish complete protection against all runtime threats.

Related documentation:

- [Threat Model](./threat-model.md)
- [Request Lifecycle](../architecture/request-lifecycle.md)
- [Policy Contract](../api/policy-contract.md)
