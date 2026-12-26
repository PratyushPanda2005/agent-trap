# Database Design

## 1. Overview

AgentTrap uses **PostgreSQL 17** with **Prisma ORM** to store application and security-related data.

The database supports:

- Agent and session management.
- Tool-call tracking.
- Threat detection results.
- Policy decisions.
- Human approvals.
- Tool execution records.
- Security events and audit logs.

## 2. Database Entities

| Entity | Purpose |
|---|---|
| `Agent` | Registered AI agents. |
| `AgentSession` | Agent interaction sessions. |
| `User` | Human users and reviewers. |
| `ToolCall` | Intercepted MCP tool requests. |
| `ThreatAnalysis` | Request and output detection results. |
| `Policy` | Configured security policies. |
| `PolicyDecision` | Allow, block or approval decisions. |
| `Approval` | Human approval requests and outcomes. |
| `ToolExecution` | Downstream tool execution records. |
| `SecurityEvent` | Security incidents and findings. |
| `AuditLog` | Security and administrative activity. |

## 3. Entity Relationships

```mermaid
erDiagram
    AGENT ||--o{ AGENT_SESSION : has
    AGENT ||--o{ TOOL_CALL : initiates
    AGENT_SESSION ||--o{ TOOL_CALL : contains

    TOOL_CALL ||--o{ THREAT_ANALYSIS : has
    TOOL_CALL ||--o{ POLICY_DECISION : receives
    TOOL_CALL ||--o{ APPROVAL : requires
    TOOL_CALL ||--o{ TOOL_EXECUTION : tracks
    TOOL_CALL ||--o{ SECURITY_EVENT : generates

    POLICY ||--o{ POLICY_DECISION : produces

    USER ||--o{ APPROVAL : reviews
    USER ||--o{ AUDIT_LOG : performs
```

## 4. Important Entity Fields

The following represents the proposed initial schema. Additional fields may be introduced during implementation.

| Entity | Important Fields |
|---|---|
| `Agent` | `id`, `name`, `description`, `status`, `metadata` |
| `AgentSession` | `id`, `agentId`, `status`, `startedAt`, `endedAt` |
| `User` | `id`, `email`, `displayName`, `role`, `status` |
| `ToolCall` | `id`, `agentId`, `sessionId`, `requestId`, `serverName`, `toolName`, `arguments`, `status`, `receivedAt`, `completedAt` |
| `ThreatAnalysis` | `id`, `toolCallId`, `stage`, `riskScore`, `isPromptInjection`, `containsSensitiveData`, `findings`, `explanation`, `status` |
| `Policy` | `id`, `name`, `isEnabled`, `priority`, `conditions`, `action`, `version` |
| `PolicyDecision` | `id`, `toolCallId`, `policyId`, `decision`, `reason`, `riskScore`, `policyVersion` |
| `Approval` | `id`, `toolCallId`, `reviewerId`, `status`, `requestSnapshot`, `expiresAt`, `reviewedAt` |
| `ToolExecution` | `id`, `toolCallId`, `attemptNumber`, `status`, `startedAt`, `completedAt`, `result`, `errorCode` |
| `SecurityEvent` | `id`, `toolCallId`, `agentId`, `type`, `severity`, `title`, `description`, `occurredAt` |
| `AuditLog` | `id`, `actorType`, `actorId`, `action`, `resourceType`, `resourceId`, `details`, `createdAt` |

Important notes:

- A tool call can have separate request and output analyses.
- A tool call can have multiple policy decisions if re-evaluated.
- Approval records must retain the exact request snapshot.
- Execution attempts must be tracked separately from the original tool call.
- Audit records should be append-oriented.

## 5. Enums

Proposed enum values:

| Enum | Values |
|---|---|
| `AgentStatus` | `ACTIVE`, `INACTIVE`, `SUSPENDED` |
| `SessionStatus` | `ACTIVE`, `ENDED`, `EXPIRED` |
| `UserRole` | `ADMIN`, `ANALYST`, `REVIEWER` |
| `ToolCallStatus` | `RECEIVED`, `ANALYZING`, `POLICY_EVALUATION`, `BLOCKED`, `APPROVAL_PENDING`, `APPROVED`, `DENIED`, `EXPIRED`, `EXECUTING`, `INSPECTING_OUTPUT`, `COMPLETED`, `FAILED`, `OUTPUT_RESTRICTED` |
| `AnalysisStage` | `REQUEST`, `OUTPUT` |
| `AnalysisStatus` | `PENDING`, `COMPLETED`, `FAILED` |
| `PolicyDecisionType` | `ALLOW`, `BLOCK`, `APPROVAL_REQUIRED` |
| `ApprovalStatus` | `PENDING`, `APPROVED`, `DENIED`, `EXPIRED`, `CANCELLED` |
| `ExecutionStatus` | `PENDING`, `RUNNING`, `SUCCEEDED`, `FAILED`, `TIMED_OUT`, `UNKNOWN` |
| `Severity` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |

Security event categories include `PROMPT_INJECTION`, `UNAUTHORIZED_ACCESS`, `SENSITIVE_DATA_EXPOSURE`, `DATA_EXFILTRATION`, `POLICY_VIOLATION` and `OUTPUT_INSPECTION_FAILURE`.

## 6. Data Integrity

- Use UUID primary keys.
- Use foreign keys for entity relationships.
- Store timestamps in UTC.
- Keep risk scores within 0–100.
- Enforce unique request identifiers where applicable.
- Prevent duplicate execution attempts.
- Preserve historical policy decisions and audit records.
- Avoid cascading deletion of security-related history.
- Use transactions for approval resolution and other critical state changes.

## 7. Sensitive Data Handling

AgentTrap may process emails, documents and other confidential content.

- Avoid storing complete tool outputs unless necessary.
- Redact secrets and sensitive information from logs.
- Restrict access to tool arguments, results and detection findings.
- Define retention periods for operational and audit records.
- Prefer redacted content or references when full content is unnecessary.

## 8. Prisma Structure

Database schema and migrations are maintained inside the backend:

```text
backend/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
└── package.json
```

Schema changes must be committed with their migration files.

Common commands:

```bash
npx prisma migrate dev --name init
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
```

## 9. Related Documentation

- [System Overview](./system-overview.md)
- [Request Lifecycle](./request-lifecycle.md)
- [Backend API](../api/backend-api.md)
- [Detection API](../api/detection-api.md)
- [Policy Contract](../api/policy-contract.md)

---

**Database:** PostgreSQL 17  
**ORM:** Prisma  
**Status:** Proposed database design  
**Scope:** Initial AgentTrap data model