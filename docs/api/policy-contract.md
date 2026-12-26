# Policy Contract

## 1. Purpose

The policy module evaluates tool-call requests using agent permissions, tool details and detection results.

It is a deterministic TypeScript module running inside the Node.js backend, not a separate service.

## 2. Input

The backend provides the policy engine with:

- Agent and session details.
- Requested tool and arguments.
- Relevant resource and permission information.
- Detection results and risk score.
- Approval context, if applicable.

Illustrative input:

```json
{
  "requestId": "req_123",
  "agentId": "agent_123",
  "toolName": "send_email",
  "riskScore": 85,
  "promptInjection": true,
  "sensitiveData": false
}
```

## 3. Policy Decision

The policy engine returns one of three decisions:

| Decision            | Meaning                                      |
| ------------------- | -------------------------------------------- |
| `ALLOW`             | The action can proceed.                      |
| `BLOCK`             | The action must be rejected.                 |
| `APPROVAL_REQUIRED` | Human approval is required before execution. |

Illustrative output:

```json
{
  "requestId": "req_123",
  "decision": "BLOCK",
  "reason": "Potential prompt injection detected.",
  "policyId": "policy_001"
}
```

## 4. Decision Requirements

- Unauthorized tool access must be blocked.
- High-risk actions may require human approval.
- Detection findings must be considered alongside permissions and policy rules.
- Missing or invalid security context must not result in automatic authorization.
- Policy decisions must be recorded for auditing.

## 5. Approval Handling

For `APPROVAL_REQUIRED`:

1. Backend creates a pending approval record.
2. Tool execution is paused.
3. User approves or denies the request.
4. Backend validates that the approval matches the original request.
5. Policy checks are performed again before execution.

An approval must not be reused for a different tool call or modified request.

## 6. Implementation Requirements

- Keep policy evaluation deterministic and independently testable.
- Validate policy inputs and outputs.
- Keep authorization logic out of the frontend.
- Do not let detection scores alone determine authorization.
- Record the decision and its reason in the audit log.

## 7. Implementation Note

The input and output examples are illustrative. Final TypeScript interfaces and policy rules should be maintained alongside the policy module.

Related documentation:

- [Detection API](./detection-api.md)
- [Request Lifecycle](../architecture/request-lifecycle.md)
- [Threat Model](../security/threat-model.md)
