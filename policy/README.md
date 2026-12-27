# AgentTrap Policy Engine (`policy/`)

Standalone, deterministic TypeScript authorization and policy engine module for **AgentTrap** (Member 4 — Security Architect & Policy Engine Developer).

This directory is intentionally separate from the root React/Vite frontend and the `backend/` Express/Prisma server so policy logic, contracts, attack scenarios, and security tests stay modular and independently testable.

## Documentation Index

| Document | Purpose |
| --- | --- |
| [POLICY_SPEC.md](POLICY_SPEC.md) | Policy engine scope, boundaries, categories, deterministic rule precedence, initial tool/resource rules, and open questions |
| [CONTRACT.md](CONTRACT.md) | Proposed evaluator input/output contract, decision semantics, and adapter boundary for backend and detection integration |
| [EVALUATOR.md](EVALUATOR.md) | Phase 2 evaluator implementation notes, defaults, security properties, and test instructions |
| [SCENARIOS.md](SCENARIOS.md) | Phase 3 mock-tool permission profiles and scenario matrix mapped to demo tools |

## Phase Status

| Phase | Status | Notes |
| --- | --- | --- |
| Phase 1 — Policy foundation and shared contract | Complete (awaiting Member 2 & 3 contract review) | Specification and contract drafted in tracked `policy/` docs |
| Phase 2 — Independently testable evaluator | Complete (with configurable pending defaults) | Standalone TypeScript evaluator and unit tests in `policy/` |
| Phase 3 — Mock-tool policies and scenarios | Complete (draft IDs pending Member 2) | 6 agent profiles and 12 tested scenarios in `policy/` |
| Phase 4 — Gateway integration support | Complete | Used by `backend/src/services/policy-engine.service.ts` |
| Phase 5 — Detection-to-policy mapping | Complete | Schema in `detection/README.md` |
| Phase 6 — Permission enforcement and bypass checks | Pending | Depends on Phases 2–5 |
| Phase 7 — Data-flow restrictions | Pending | Depends on gateway & detection context |
| Phase 8 — Approval conditions | Pending | Depends on Member 2 approval binding |
| Phase 9 — Auditability | Pending | Depends on Member 2 audit contract |
| Phase 10 — Attack simulation and security validation | Pending | Extends the 7 implementation plan scenarios |
| Phase 11 — End-to-end integration | Pending | Depends on all four components |
| Phase 12 — Demo and documentation | Pending | Final tracked security docs and demo sequence |
