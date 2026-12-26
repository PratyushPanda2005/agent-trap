# Request Lifecycle

## 1. Overview

AgentTrap intercepts an agent's tool calls, evaluates their risk, enforces security policies, and inspects tool outputs before returning them to the agent.

## 2. Request Flow

```mermaid
sequenceDiagram
    participant A as AI Agent
    participant G as MCP Gateway
    participant D as Detection Service
    participant P as Policy Engine
    participant M as Downstream MCP Server
    participant DB as PostgreSQL

    A->>G: Tool call
    G->>G: Validate request
    G->>D: Analyze request
    D-->>G: Risk analysis
    G->>P: Evaluate permissions and risk
    P-->>G: ALLOW / BLOCK / APPROVAL_REQUIRED

    alt Blocked
        G->>DB: Record decision
        G-->>A: Reject request
    else Approval required
        G->>DB: Create approval request
        G-->>A: Pending approval
    else Allowed
        G->>M: Execute tool
        M-->>G: Tool output
        G->>D: Analyze output
        D-->>G: Output analysis
        G->>P: Evaluate output
        P-->>G: Output decision
        G->>DB: Record execution and audit data
        G-->>A: Return permitted output
    end
```

## 3. Lifecycle Stages

### 3.1 Request Reception and Validation

- The agent sends a tool call to AgentTrap's MCP server.
- The gateway identifies the agent, session, tool, and arguments.
- Validate the request structure, tool availability, and required fields.
- Reject malformed or unauthorized requests before execution.

### 3.2 Request Detection

The detection service analyzes the request and relevant untrusted content for:

- Prompt injection attempts.
- Sensitive-data exposure.
- Suspicious instructions or tool usage.
- Potential data exfiltration.

It returns findings and a risk assessment. Detection results inform policy evaluation but do not authorize execution.

### 3.3 Policy Evaluation

The TypeScript policy engine evaluates:

- Agent and session permissions.
- Tool and resource access.
- Detection findings and risk level.
- Approval requirements.

It returns one of three decisions:

| Decision            | Action                   |
| ------------------- | ------------------------ |
| `ALLOW`             | Continue to execution    |
| `BLOCK`             | Reject the request       |
| `APPROVAL_REQUIRED` | Pause until human review |

### 3.4 Human Approval

For requests requiring approval:

- Create an approval record.
- Keep the tool call pending.
- Allow an authorized reviewer to approve or deny it.
- Bind approval to the exact agent, tool, arguments, and request.
- Revalidate the request and policy before execution.

An approval must not authorize a modified or different request. Expired or already-processed approvals must not trigger execution.

### 3.5 Tool Execution

If the request is allowed, the backend forwards it to the appropriate downstream MCP server.

- Execute only through the gateway.
- Capture the execution result and status.
- Handle tool errors and timeouts.
- Avoid automatically retrying operations that may cause duplicate side effects.

### 3.6 Output Inspection

Tool responses may contain malicious instructions or sensitive information.

- Inspect returned content before passing it to the agent.
- Check for prompt injection and sensitive-data exposure.
- Apply policy to the output findings.
- Block or restrict unsafe output when required.

### 3.7 Persistence and Audit

Record relevant lifecycle events in PostgreSQL, including:

- Tool requests and execution outcomes.
- Detection findings and risk assessments.
- Policy decisions.
- Approval requests and reviewer decisions.
- Security events and audit records.

Avoid storing unnecessary sensitive content in logs.

### 3.8 Response

Return the permitted tool result or an appropriate rejection, approval-pending, or execution-error response to the agent.

## 4. Failure Handling

| Failure                       | Expected behavior                  |
| ----------------------------- | ---------------------------------- |
| Invalid request               | Reject before execution            |
| Detection service unavailable | Fail closed for protected requests |
| Policy evaluation failure     | Do not execute                     |
| Approval denied or expired    | Reject execution                   |
| Tool execution failure        | Return error and record outcome    |
| Unsafe tool output            | Block or restrict the response     |

Security checks must not be bypassed because a dependent service is unavailable.

## 5. Security Requirements

- All protected tool calls must pass through the MCP gateway.
- Agents must not directly access downstream protected tools.
- Detection and authorization must remain separate.
- Inspect both incoming requests and outgoing tool results.
- Preserve data-origin information where possible to identify untrusted content.
- Revalidate permissions and approval before executing a pending request.
- Record security decisions and execution outcomes for auditing.

## 6. Request States

A tool call may move through the following conceptual states:

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> VALIDATING
    VALIDATING --> ANALYZING
    ANALYZING --> EVALUATING

    EVALUATING --> BLOCKED
    EVALUATING --> PENDING_APPROVAL
    EVALUATING --> EXECUTING

    PENDING_APPROVAL --> BLOCKED: Denied / Expired
    PENDING_APPROVAL --> EVALUATING: Approved and revalidated

    EXECUTING --> INSPECTING_OUTPUT
    INSPECTING_OUTPUT --> COMPLETED
    INSPECTING_OUTPUT --> BLOCKED: Unsafe output

    VALIDATING --> FAILED
    ANALYZING --> FAILED
    EVALUATING --> FAILED
    EXECUTING --> FAILED
```

These states describe the lifecycle; they do not require a separate state-management service.

## Related Documentation

- [System Overview](./system-overview.md)
- [Database Design](./database-design.md)
- [Detection API](../api/detection-api.md)
- [Policy Contract](../api/policy-contract.md)
- [Backend API](../api/backend-api.md)
