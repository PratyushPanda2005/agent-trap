# Policy Evaluator Implementation (Phase 2)

## Overview

`policy/src/evaluator.ts` implements the pure, synchronous, deterministic `evaluatePolicy(input, configOverrides?)` function defined in [CONTRACT.md](CONTRACT.md). It has zero runtime dependencies and no network, database, or filesystem access.

## Module Structure

| File | Purpose |
| --- | --- |
| `src/types.ts` | Shared TypeScript types for inputs, config, and outputs |
| `src/config.ts` | `DEFAULT_POLICY_CONFIG` and `resolvePolicyConfig` helper |
| `src/evaluator.ts` | Deterministic 11-step rule evaluator (`evaluatePolicy`) |
| `src/index.ts` | Public package exports |
| `tests/evaluator.test.mjs` | Node built-in test suite covering decisions, boundaries, and edge cases |

## Configuration Defaults

| Option | Default | Status |
| --- | --- | --- |
| `blockThreshold` | `80` | Draft (confirm with Member 3 risk scale) |
| `reviewThreshold` | `60` | Draft (aligned with existing demo threshold) |
| `approvalRequiredTools` | `["payments.submit"]` | Draft |
| `onDetectionUnavailable` | `"BLOCK"` | Fail-closed default; configurable to `"APPROVAL_REQUIRED"` pending Member 2 agreement |

## Security Properties Enforced

- **Input fail-closed (`POL-INPUT-001`):** Missing required identifiers, missing `allowedTools`, or invalid/out-of-range `riskScore` return `BLOCK`.
- **Tool least privilege (`POL-TOOL-DENY-001`, `POL-TOOL-ALLOW-001`):** Explicit denials override allowlists; unlisted tools are blocked regardless of risk score.
- **Boundary-safe resource matching (`POL-RES-DENY-001`, `POL-RES-ALLOW-001`):** Uses segment-boundary prefix matching (so `/workspace/agent-research` does **not** match `/workspace/agent-research-other`) and rejects any path containing a `..` traversal segment.
- **Sensitive outbound data (`POL-DATA-001`):** Blocks outbound calls (`actionType: "send"`, `resource.destination` present, or `email.send`) when detection flags `sensitiveDataDetected: true`.
- **Risk cannot override permission or malicious blocks (`POL-RISK-BLOCK-001`):** Malicious classifications and scores `>= blockThreshold` always return `BLOCK`, even if a valid approval flag is present.
- **Request-bound approvals (`POL-APR-TOOL-001`, `POL-RISK-APR-001`):** An approval only satisfies review/approval rules when both `hasValidApproval === true` and `approvalBindingMatched === true`.

## Running Tests

Requires Node.js 24+ (native TypeScript type stripping + `node:test`):

```bash
cd policy
npm test
```

## Known Limitations (Phase 2)

- Does not yet integrate with Member 2's gateway or Prisma database.
- Does not yet map Member 3's actual `POST /analyze` payload (adapter pending Phase 5).
- Path normalization checks literal `..` segments only; symlink/canonical-path resolution must be handled by the gateway/tool runtime.
