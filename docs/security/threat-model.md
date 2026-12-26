# Threat Model

## 1. Purpose

This document identifies the primary threats AgentTrap is designed to address and the security boundaries required to protect AI agents during tool execution.

## 2. Assets to Protect

- Agent credentials and session information.
- Emails, documents and files accessed by agents.
- Sensitive data and internal resources.
- Tool permissions and execution controls.
- Approval records and audit logs.

## 3. Threats

| Threat                    | Description                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| Indirect Prompt Injection | Malicious instructions embedded in emails, webpages or documents influence agent behavior. |
| Unauthorized Tool Access  | An agent attempts to use tools or resources beyond its permissions.                        |
| Data Exfiltration         | Sensitive information is sent to unauthorized external destinations.                       |
| Malicious Tool Output     | A tool returns untrusted content designed to manipulate subsequent agent actions.          |
| Approval Bypass           | An action proceeds without the required human approval.                                    |
| Audit Tampering           | Security records are modified or deleted to hide malicious activity.                       |

## 4. Attack Surfaces

- Incoming MCP tool-call requests.
- Tool arguments and agent-provided context.
- External content returned by tools.
- Downstream MCP tool servers.
- Approval and policy management APIs.
- Database records and audit logs.

## 5. Security Measures

| Threat                | AgentTrap Protection                                                  |
| --------------------- | --------------------------------------------------------------------- |
| Prompt Injection      | Analyze untrusted content before it influences tool execution.        |
| Unauthorized Access   | Enforce tool and resource permissions through the policy engine.      |
| Data Exfiltration     | Inspect tool outputs and sensitive-data flows.                        |
| Malicious Tool Output | Analyze tool responses before returning them to the agent.            |
| Approval Bypass       | Validate approvals against the exact original request.                |
| Audit Tampering       | Restrict access to audit records and track security-relevant actions. |

## 6. Security Principles

- All protected tool calls must pass through the MCP gateway.
- Agents must not bypass the gateway to access protected tools directly.
- Detection and authorization must remain separate.
- High-risk actions must follow policy and approval requirements.
- Failed security checks must not result in automatic permission.
- Tool outputs must be treated as untrusted input.
- Sensitive information must not be unnecessarily logged or exposed.

## 7. Scope and Limitations

AgentTrap focuses on runtime protection of AI agent tool interactions.

It does not guarantee protection against every model vulnerability, compromised infrastructure, malicious administrators or attacks outside its monitored execution path.

Its effectiveness depends on correct gateway integration, tool coverage, policy configuration and detection quality.

Related documentation:

- [System Overview](../architecture/system-overview.md)
- [Request Lifecycle](../architecture/request-lifecycle.md)
- [Detection API](../api/detection-api.md)
- [Policy Contract](../api/policy-contract.md)
