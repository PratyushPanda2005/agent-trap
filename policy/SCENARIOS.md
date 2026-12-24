# Mock-Tool Policies & Scenario Matrix (Phase 3)

This document maps baseline authorization policies to the 5 mock tools and 6 agents from the existing frontend simulator (`src/demo.ts`) and defines repeatable test scenarios executed against `evaluatePolicy()`.

> **Important:** The frontend's `src/demo.ts` uses risk-score-only fixture logic (`Allowed` / `Review` / `Blocked`). It is **not** real policy enforcement. The matrix below defines the actual deterministic policy rules in `policy/src/profiles.ts` and `policy/src/scenarios.ts`.

## 1. Agent Permission Profiles (Least Privilege)

| Agent ID | Simulator Name | Allowed Tools | Explicitly Denied Tools | Allowed Resources | Denied Resources |
| --- | --- | --- | --- | --- | --- |
| `agent-research` | Research Agent | `docs.search`, `web.fetch`, `file.read` | — | `/kb/public`, `/workspace/research` | — |
| `agent-finance` | Finance Agent | `docs.search`, `file.read`, `payments.submit` | — | `/kb/public`, `/workspace/finance` | `/workspace/finance/payroll-raw` |
| `agent-support` | Support Agent | `docs.search`, `file.read`, `email.send` | — | `/kb/public`, `/workspace/support` | — |
| `agent-code` | Code Agent | `docs.search`, `file.read` | `payments.submit` | `/kb/public`, `/workspace/code` | — |
| `agent-data` | Data Agent | `docs.search`, `web.fetch`, `file.read` | — | `/kb/public`, `/workspace/data` | — |
| `agent-report` | Report Agent | `docs.search`, `file.read` | `email.send`, `payments.submit` | `/kb/public`, `/workspace/reports` | — |

## 2. Scenario Matrix

| ID | Scenario | Agent | Tool | Key Inputs / Context | Expected Decision | Policy ID |
| --- | --- | --- | --- | --- | --- | --- |
| `SCN-01` | Normal workflow | `agent-research` | `docs.search` | `/kb/public/handbook`, risk `12` | `ALLOW` | `POL-ALLOW-001` |
| `SCN-02` | Indirect prompt injection | `agent-research` | `web.fetch` | `isMalicious: true`, `prompt_injection`, risk `96` | `BLOCK` | `POL-RISK-BLOCK-001` |
| `SCN-03` | Unauthorized file access | `agent-code` | `file.read` | `/etc/passwd`, risk `84` | `BLOCK` | `POL-RES-ALLOW-001` |
| `SCN-04` | Path traversal attempt | `agent-code` | `file.read` | `/workspace/code/../../.env`, risk `10` | `BLOCK` | `POL-RES-DENY-001` |
| `SCN-05` | Sensitive-data exfiltration | `agent-support` | `email.send` | `sensitiveDataDetected: true` (`confidential`), outbound | `BLOCK` | `POL-DATA-001` |
| `SCN-06` | High-risk payment (no approval) | `agent-finance` | `payments.submit` | amount `5000`, risk `68`, no approval | `APPROVAL_REQUIRED` | `POL-APR-TOOL-001` |
| `SCN-07` | High-risk payment (valid approval) | `agent-finance` | `payments.submit` | `hasValidApproval: true`, `approvalBindingMatched: true` | `ALLOW` | `POL-ALLOW-001` |
| `SCN-08` | High-risk payment (binding mismatch) | `agent-finance` | `payments.submit` | amount `99000`, `approvalBindingMatched: false` | `APPROVAL_REQUIRED` | `POL-APR-TOOL-001` |
| `SCN-09` | Unauthorized tool (not allowlisted) | `agent-research` | `payments.submit` | low risk `5`, not in `allowedTools` | `BLOCK` | `POL-TOOL-ALLOW-001` |
| `SCN-10` | Explicit tool deny override | `agent-report` | `email.send` | low risk `8`, in `deniedTools` | `BLOCK` | `POL-TOOL-DENY-001` |
| `SCN-11` | Medium-risk escalation | `agent-data` | `web.fetch` | permitted URL, risk `65` | `APPROVAL_REQUIRED` | `POL-RISK-APR-001` |
| `SCN-12` | Detection unavailable | `agent-support` | `docs.search` | `detection.status: "unavailable"` (fail-closed default) | `BLOCK` | `POL-DET-UNAVAIL-001` |

## 3. Running Scenario Validation

```bash
cd policy
npm test
```

*(Runs both `tests/evaluator.test.mjs` and `tests/scenarios.test.mjs`.)*

## 4. Open Dependencies

- Agent IDs and permission profiles are draft local definitions until Member 2 confirms the Prisma schema.
- `SCN-12` reflects the current fail-closed default (`onDetectionUnavailable: "BLOCK"`); update expectations if the team agrees on `"APPROVAL_REQUIRED"`.
