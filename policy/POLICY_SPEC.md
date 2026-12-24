# AgentTrap Policy Specification (Phase 1)

## 1. Purpose

The Policy Engine provides **deterministic authorization decisions** for AI agent tool calls intercepted by the AgentTrap MCP gateway. Given an agent's identity, permissions, requested tool and resource, optional threat detection findings, and request context, it returns one of:

- `ALLOW` — Request may proceed to execution.
- `BLOCK` — Request must be rejected before tool execution.
- `APPROVAL_REQUIRED` — Request must be held for explicit human review before execution.

## 2. Responsibility and Boundaries

### In scope (Member 4)
- Agent, tool, and resource permission evaluation.
- Deterministic authorization rule ordering and conflict resolution.
- Risk-based escalation rules (secondary to permissions, never the sole check).
- Approval trigger conditions and binding requirements.
- Clear human-readable reasons and stable policy identifiers (`policyId`).
- Attack scenarios, bypass checks, and security validation.

### Out of scope
- Intercepting MCP requests or calling downstream tools (Member 2).
- Persisting agents, approvals, policies, or audit logs in PostgreSQL (Member 2).
- Prompt injection detection, NLP/ML scoring, or sensitive-data extraction (Member 3).
- Dashboard UI, charts, or approval queue interface (Member 1).

## 3. Core Security Principles

1. **Deterministic decisions:** Identical inputs and policy configuration always produce the same decision, `policyId`, and `policyCategory`.
2. **Fail closed on invalid authorization input:** Missing required identity, tool, or permission fields produce `BLOCK` (`POL-INPUT-001`).
3. **Never risk-only:** A low risk score never overrides a denied tool or restricted resource.
4. **Least privilege:** Tools not explicitly allowed for an agent are blocked by default.
5. **Approval is request-bound:** An approval only satisfies an `APPROVAL_REQUIRED` rule when the gateway confirms both validity and exact request binding (and revalidates before execution).

## 4. Policy Categories

| Category | Description |
| --- | --- |
| `INPUT_VALIDATION` | Missing or malformed required evaluation fields |
| `AGENT_PERMISSION` | Unknown, disabled, or unauthorized agent state (when provided) |
| `TOOL_PERMISSION` | Explicit tool allowlist/denylist checks |
| `RESOURCE_RESTRICTION` | Path, domain, workspace, or namespace restrictions |
| `SENSITIVE_DATA` | Data-flow restrictions involving sensitive data and outbound destinations |
| `RISK_ESCALATION` | Threshold-based blocks or reviews informed by detection findings |
| `APPROVAL_RULE` | Mandatory human-approval gates for high-impact tools/actions |
| `DEFAULT` | Baseline decision when no restrictive rule matches |

## 5. Rule Evaluation Precedence (First Match Wins)

Rules execute in strict priority order:

| Priority | Policy ID | Category | Condition | Decision |
| --- | --- | --- | --- | --- |
| 1 | `POL-INPUT-001` | `INPUT_VALIDATION` | Missing required fields (`agentId`, `sessionId`, `toolName`, `agentPermissions`) or invalid risk score range | `BLOCK` |
| 2 | `POL-TOOL-DENY-001` | `TOOL_PERMISSION` | `toolName` is explicitly listed in `agentPermissions.deniedTools` | `BLOCK` |
| 3 | `POL-TOOL-ALLOW-001` | `TOOL_PERMISSION` | `toolName` is not in `agentPermissions.allowedTools` | `BLOCK` |
| 4 | `POL-RES-DENY-001` | `RESOURCE_RESTRICTION` | `resource.target` matches `agentPermissions.deniedResources` | `BLOCK` |
| 5 | `POL-RES-ALLOW-001` | `RESOURCE_RESTRICTION` | `allowedResources` is defined and `resource.target` does not match any allowed resource | `BLOCK` |
| 6 | `POL-DATA-001` | `SENSITIVE_DATA` | Detection reports sensitive data **and** action/destination is outbound or external | `BLOCK` |
| 7 | `POL-RISK-BLOCK-001` | `RISK_ESCALATION` | Detection reports `isMalicious === true` **or** `riskScore >= blockThreshold` (draft: `80`) | `BLOCK` |
| 8 | `POL-DET-UNAVAIL-001` | `RISK_ESCALATION` | Detection status is `"unavailable"` or `"error"` | *Configurable — pending team agreement (`BLOCK` vs `APPROVAL_REQUIRED`)* |
| 9 | `POL-APR-TOOL-001` | `APPROVAL_RULE` | Tool is configured as always-approval-required, unless valid request-bound approval is confirmed | `APPROVAL_REQUIRED` |
| 10 | `POL-RISK-APR-001` | `RISK_ESCALATION` | Detection `riskScore >= reviewThreshold` (draft: `60`) and `< blockThreshold`, unless valid request-bound approval is confirmed | `APPROVAL_REQUIRED` |
| 11 | `POL-ALLOW-001` | `DEFAULT` | All checks passed | `ALLOW` |

## 6. Initial Tool & Resource Baseline (Aligned with Existing Simulator)

The current frontend fixture (`src/demo.ts`) defines five mock tools. Below is the proposed baseline mapping — separate from the frontend's risk-only fixture logic:

| Tool | Action Type | Baseline Rule (Draft) |
| --- | --- | --- |
| `docs.search` | `read` | `ALLOW` when agent has permission and target is inside approved knowledge base |
| `web.fetch` | `read` | `ALLOW` when permitted; `BLOCK` on prompt injection / malicious detection |
| `file.read` | `read` | `BLOCK` if target escapes agent's allowed workspace prefix |
| `email.send` | `send` | `BLOCK` when sensitive data is detected for an external destination; otherwise subject to permission and risk rules |
| `payments.submit` | `financial` | `APPROVAL_REQUIRED` for authorized agents (valid request-bound approval required to proceed); `BLOCK` if unauthorized |

> **Note:** `src/demo.ts` uses labels `Allowed`, `Review`, and `Blocked` with risk-score-only thresholds. Those are UI fixture behaviors only and do not represent real policy enforcement.

## 7. Open Questions & Unresolved Dependencies

### Member 2 (Backend & MCP Gateway — Node.js / TypeScript / Express / Prisma)
1. Will `backend/` import the standalone `policy/` TypeScript module directly, or build it as a local package/workspace dependency?
2. What exact field names and ID formats will Prisma use for agents, sessions, tool calls, permissions, and approvals?
3. What is the agreed system failure policy when the detection service is unavailable or times out (`BLOCK` vs. `APPROVAL_REQUIRED`)?
4. Will the gateway pass verified approval flags (`hasValidApproval`, `approvalBindingMatched`) when revalidating an approved request?
5. What fields will the audit log endpoint/table accept for policy decisions?

### Member 3 (Threat Detection Engine — Python / FastAPI)
1. What is the exact JSON schema returned by `POST /analyze`?
2. Is `riskScore` scaled `0–100` or `0.0–1.0`?
3. How are sensitive-data findings represented (boolean flag, entity/category list, or redacted spans)?
4. Will tool outputs use the same response schema as tool inputs?

### Team Alignment
1. Confirm the default failure policy for unavailable detection (`BLOCK` vs. `APPROVAL_REQUIRED`).
2. Confirm whether `docs/` should remain ignored in `.gitignore` (note: root `README.md` currently links to `docs/AgentTrap_Frontend_PRD.pdf`).
