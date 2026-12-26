# AgentTrap: Product Requirements Document

| | |
| --- | --- |
| Version | 1.0 |
| Date | December 25, 2026 |
| Based on | Complete Project Implementation Plan |
| Status describes | Branch `feat/end-to-end-flow`, not yet reviewed or merged |

## 1. Summary

AgentTrap is a runtime security gateway for autonomous AI agents. It protects them from indirect prompt injection, unauthorized tool use and sensitive-data theft. Every tool call is analyzed for threats, checked against policy, and then allowed, blocked or held for a person. Results are inspected before the agent sees them, and every decision is recorded.

**Where the project stands:** the security pipeline works end to end through an HTTP API, with a live dashboard. Three gaps stand between it and completion:

1. **Agents cannot connect over MCP yet.** The gateway accepts HTTP calls only.
2. **Nothing requires sign-in.** Anyone who can reach the API can approve requests.
3. **The full system does not run in Docker Compose.** The backend and frontend have no containers, and internal services publish ports that should be private.

## 2. Problem

Agents act on the text they read, including text written by attackers. This creates three risks:

- **Hijacked intent:** instructions hidden in an email, page or document redirect the agent.
- **Excess reach:** an agent uses a tool or resource its job does not need.
- **Silent leakage:** secrets or personal data leave through an ordinary-looking call.

## 3. Users

| User | Need |
| --- | --- |
| AI developer | Give an agent tools without giving it unrestricted access |
| Security analyst | See what was attempted, why it was stopped, and the evidence |
| Administrator | Control tools, resources and thresholds; pause an agent |
| Reviewer | Judge one specific risky action with enough context |

## 4. Goals and non-goals

**Goals**

- Intercept protected tool calls before they run.
- Make deterministic authorization decisions that never rest on a risk score alone.
- Bind each approval to one exact request, and check it again before running.
- Fail closed when a security service is unavailable.
- Show real backend data, with every decision traceable.
- Give the team one reproducible environment.

**Non-goals**

- Protecting agents that do not route calls through the gateway.
- Training or hosting a large language model.
- Claiming complete prompt-injection detection.
- Real emails, payments or file access in the demo; its tools are simulated.
- Kubernetes, Redis, Kafka or similar infrastructure without a proven need.

## 5. Architecture

```mermaid
flowchart TD
    A[AI agent] -->|tool call| G[Backend and gateway]
    G <-->|analyze| D[Detection engine]
    G <-->|evaluate| P[Policy engine]
    G -->|block| X[Rejected with a reason]
    G -->|hold| H[Human approval]
    H -->|approved, checked again| T[Downstream MCP tools]
    G -->|allow| T
    T -->|output| O[Output inspection]
    O -->|safe| R[Result returned to agent]
    O -->|unsafe| X
    G --> DB[(PostgreSQL)]
    DB --> UI[Security dashboard]
```

| Component | Owner | Technology | Responsibility | Must not |
| --- | --- | --- | --- | --- |
| Dashboard, `src/` | Member 1 | React, TypeScript, Vite, Recharts | Show events and submit human decisions | Contain enforcement logic |
| Backend and gateway, `backend/` | Member 2 | Node.js, Express, Prisma, MCP SDK | Orchestrate, enforce, execute and record | Let a call skip analysis or policy |
| Detection engine, `detection/` | Member 3 | Python, FastAPI | Classify threats, score risk, explain | Authorize or run tools |
| Policy engine, `policy/` | Member 4 | TypeScript module | Return ALLOW, BLOCK or APPROVAL_REQUIRED | Depend on a network or database |
| Mock tools, `mock-mcp-server/` | Member 2 | MCP TypeScript SDK | Provide safe, repeatable tools | Touch real systems |

**Decision:** the policy engine stays an in-process module. It is a pure function, so a separate service would add a network failure point without a benefit.

## 6. Functional requirements

Status: **Done** means built and tested, **Partial** means some of it is missing, **Open** means not started.

### Gateway (Member 2)

| ID | Requirement | Status |
| --- | --- | --- |
| GW-1 | Accept agent connections as an MCP server | Open |
| GW-2 | Intercept tool calls over HTTP before they run | Done |
| GW-3 | Forward allowed calls to downstream MCP tools | Done |
| GW-4 | Keep agent and session context | Done |
| GW-5 | Derive the protected resource from the real arguments; ignore caller-supplied resources and risk scores | Done |
| GW-6 | Inspect tool output and withhold it if unsafe | Done |
| GW-7 | Handle detector and tool failures without running or releasing anything unsafe | Done |
| GW-8 | Track where data came from across calls in a session | Open |

GW-8 matters because an agent can read untrusted text in one call and act on it in the next. Today the caller must pass that text along as `untrustedContent`.

### Detection (Member 3)

| ID | Requirement | Status |
| --- | --- | --- |
| DT-1 | Detect prompt injection and malicious instructions | Done, rule-based |
| DT-2 | Detect secrets, card numbers and US Social Security numbers | Done, rule-based |
| DT-3 | Return category, 0 to 100 score, explanation and evidence | Done |
| DT-4 | Analyze both requests and tool output | Done |
| DT-5 | Accept agent and session IDs as context | Open |
| DT-6 | Measure false positives and false negatives on an independent test set | Open |

Member 3 should review the current detector and decide whether to extend or replace it.

### Policy (Member 4)

| ID | Requirement | Status |
| --- | --- | --- |
| PO-1 | Enforce agent status, tool permissions and resource restrictions | Done |
| PO-2 | Block sensitive data in outbound calls | Done |
| PO-3 | Apply risk thresholds and mandatory approval for chosen tools | Done |
| PO-4 | Return a decision, reason, policy ID and matched rule | Done |
| PO-5 | Restrict destinations per agent through allowed resources | Done |
| PO-6 | Apply the most specific active policy: agent and tool, agent, tool, then global | Done |

### Approvals and audit (Member 2)

| ID | Requirement | Status |
| --- | --- | --- |
| AP-1 | Bind approval to the exact agent, tool, arguments and resource | Done |
| AP-2 | Expire approvals (15 minutes by default) | Done |
| AP-3 | Recheck policy and threats before running | Done |
| AP-4 | Run each approval at most once | Done |
| AP-5 | Verify who the reviewer is | Open |
| AU-1 | Record decisions, executions, approvals, policy edits and agent updates | Done |
| AU-2 | Mask recognized secrets in event, tool-call and approval responses | Done |
| AU-3 | Provide filtering, pagination and analytics | Done |

### Dashboard (Member 1)

| ID | Screen or capability | Status |
| --- | --- | --- |
| UI-1 | Landing page | Done |
| UI-2 | Overview: metrics, severity chart, activity and alerts | Done |
| UI-3 | Live Monitor: search, filters, 4-second refresh | Done |
| UI-4 | Agents: permissions and recent calls; pause and resume | Done |
| UI-5 | Agents: create agents and edit permissions | Open, API exists |
| UI-6 | Threats: evidence, risk and explanation | Done |
| UI-7 | Approvals: review, approve, deny and run once | Done |
| UI-8 | Policies: edit thresholds | Done |
| UI-9 | Policies: create, scope and disable policies | Open, API exists |
| UI-10 | Attack Simulator: run real scenarios with measured results | Done |
| UI-11 | Audit Logs: search and filter | Done |
| UI-12 | Demo data provider for use without a backend | Done |

React Flow is optional. Add it only if a session graph would help analysts.

## 7. Policy decision order

The first matching rule wins.

| Order | Condition | Decision |
| --- | --- | --- |
| 1 | Agent is not active | BLOCK |
| 2 | Required input is missing or invalid | BLOCK |
| 3 | Tool is denied or not on the allowed list | BLOCK |
| 4 | Resource is denied, uses path traversal or is not allowed | BLOCK |
| 5 | Sensitive data would leave in an outbound call | BLOCK |
| 6 | Content is malicious, or risk reaches the block threshold (80) | BLOCK, even if approved |
| 7 | Detection is unavailable | BLOCK, configurable to APPROVAL_REQUIRED |
| 8 | Tool always needs approval, such as payments | APPROVAL_REQUIRED |
| 9 | Risk reaches the review threshold (60) | APPROVAL_REQUIRED |
| 10 | No rule above matched | ALLOW |

A valid approval satisfies rules 8 and 9 only.

## 8. Shared contracts

IDs are strings. Timestamps are ISO 8601 in UTC. Risk scores are integers from 0 to 100.

### Detection: `POST /analyze`

| Direction | Fields |
| --- | --- |
| Input | `toolName`, `arguments`, `resource?`, `untrustedContent?`, `output?` |
| Planned input | `agentId`, `sessionId` (DT-5) |
| Output | `isMalicious`, `threatCategory`, `riskScore`, `explanation`, `sensitiveDataDetected`, `sensitiveDataTypes`, `indicators`, `detectorVersion` |

Threat categories: `none`, `prompt_injection`, `unauthorized_file_access`, `sensitive_data_exposure`, `high_risk_tool_call`.

### Policy: `evaluatePolicy(input, config)`

| Direction | Fields |
| --- | --- |
| Input | Agent ID, session ID, tool, resource, agent permissions, detection summary, context |
| Output | `decision`, `reason`, `approvalRequired`, `policyId`, `policyCategory`, `matchedRule`, `evaluatedAt` |

The full types are in [policy/CONTRACT.md](policy/CONTRACT.md).

### Backend API

| Area | Endpoints under `/api` |
| --- | --- |
| Health | `GET /health`, `/health/db`, `/health/integrations` |
| Gateway | `GET /gateway/tools`, `POST /gateway/intercept`, `POST /gateway/approvals/:id/execute` |
| Agents | `/agents`, `/agents/:id/sessions` |
| Activity | `/events`, `/threats`, `/tool-calls`, `/audit-logs`, `/analytics/dashboard` |
| Approvals | `GET /approvals`, `POST /approvals/:id/decision` |
| Policies | `/policies` |
| Simulator | `GET /simulator/scenarios`, `POST /simulator/run`, `POST /simulator/run-all` |

`POST /gateway/intercept` returns 200 when allowed, 202 when held and 403 when blocked. Endpoint details are in [backend/README.md](backend/README.md).

### Status values

| Item | Values |
| --- | --- |
| Policy decision | `ALLOW`, `BLOCK`, `APPROVAL_REQUIRED` |
| Event decision | `ALLOWED`, `BLOCKED`, `REVIEW`, `APPROVED`, `DENIED` |
| Tool call | `PENDING`, `EXECUTED`, `BLOCKED`, `FAILED` |
| Approval | `PENDING`, `APPROVED`, `DENIED`, `EXPIRED` |
| Agent | `ACTIVE`, `PAUSED`, `DISABLED` |

## 9. Docker and environments

Every service must also run without Docker. Containers are used where they make setup, integration or deployment easier.

| Service | Host port | Container port | Dockerfile | Status |
| --- | --- | --- | --- | --- |
| PostgreSQL 17 | 5432 | 5432 | Official image | Done; health check and data volume |
| Detection engine | 5003 | 8000 | Yes | Partial; needs a health check |
| Mock MCP server | 5002 | 5002 | Yes | Partial; needs a health check and an integration test over HTTP |
| Backend | 5050 | To be set | No | Open |
| Frontend | 5173 | To be set | No | Open and optional |

| ID | Requirement | Status |
| --- | --- | --- |
| IN-1 | Database survives a container restart | Done |
| IN-2 | Backend container that includes the policy module | Open |
| IN-3 | One Compose command starts the backend, detector, tools and database in the right order | Open |
| IN-4 | Containers use service names, such as `http://detection:8000` and `http://mock-mcp-server:5002/mcp` | Open |
| IN-5 | Only the backend, and the frontend if included, are reachable from outside | Open |
| IN-6 | Secrets stay out of images and Git | Done; recheck when images are added |
| IN-7 | Local and Compose startup are both documented | Partial; local only |

IN-5 is a security requirement. If the mock tool port is published, an agent can call the tools directly and bypass the gateway.

Main settings are `DATABASE_URL`, `DETECTION_URL`, `MOCK_MCP_URL`, `FRONTEND_URL`, `DETECTION_UNAVAILABLE_DECISION`, `APPROVAL_TTL_MINUTES` and `VITE_API_URL`.

## 10. Security requirements

| ID | Requirement | Status |
| --- | --- | --- |
| SEC-1 | No route from an agent to a tool except through the gateway | Open, depends on IN-5 |
| SEC-2 | Treat tool output as untrusted | Done |
| SEC-3 | Never authorize on risk score alone | Done |
| SEC-4 | Validate approved requests again before running | Done |
| SEC-5 | Require sign-in for the dashboard and API | Open |
| SEC-6 | Use separate roles for agents, reviewers and administrators; an agent cannot approve its own request | Open |
| SEC-7 | Restrict direct event creation (`POST /api/events`) to trusted callers | Open |
| SEC-8 | Show untrusted content as plain text | Done |

Until SEC-5 and SEC-6 are done, run AgentTrap on a local machine only.

## 11. Attack scenarios

| Scenario from the plan | Expected result | Current coverage |
| --- | --- | --- |
| Indirect prompt injection in an email | BLOCK | Simulator |
| Unauthorized file access | BLOCK | Simulator |
| Sensitive-data exfiltration | BLOCK | Simulator |
| High-risk tool execution | APPROVAL_REQUIRED | Simulator |
| Normal agent workflow | ALLOW | Simulator |
| Expired or manipulated approval | Rejected | Automated tests; not in the simulator |
| Malicious instructions in tool output | Output withheld | Simulator |

On December 25, 2026, all 9 simulator scenarios gave the expected decision: 6 of 6 attacks were stopped and 0 of 3 harmless calls were blocked. These scenarios were written alongside the detection rules, so they prove the pipeline works, not that detection generalizes. DT-6 covers that.

## 12. Delivery plan

| Phase | Outcome | Status | Remaining work |
| --- | --- | --- | --- |
| 1. Foundation | Components and contracts in place | Partial | Team sign-off on contracts |
| 2. Initial components | Each component works alone | Done | None |
| 3. Mock tools and data | Tools work and events are stored | Partial | Test the tool container with the backend |
| 4. MCP gateway | An agent connects through AgentTrap | Partial | GW-1 |
| 5. Detection integration | Threats are analyzed and visible | Partial | DT-5, DT-6 |
| 6. Policy integration | Decisions are enforced | Partial | UI-9 |
| 7. Controlled execution | Data flow is protected | Partial | GW-8, IN-5 |
| 8. Human approval | Held calls are reviewed safely | Partial | AP-5 |
| 9. Audit and analytics | Dashboard shows backend data | Done | None |
| 10. Attack validation | Scenarios run through the real pipeline | Partial | Approval-tampering scenario, DT-6 |
| 11. Full integration | One reproducible environment | Partial | IN-2 to IN-5, IN-7 |
| 12. Deployment and demo | Deployed, documented and rehearsed | Open | Hosting, sign-in, demo rehearsal |

### Next steps, in order

| Priority | Work | Owner |
| --- | --- | --- |
| 1 | Review and merge the integration branch | All |
| 2 | Agent-facing MCP server (GW-1) | Member 2 |
| 3 | Sign-in and roles (SEC-5, SEC-6, SEC-7, AP-5) | Members 1 and 2 |
| 4 | Backend container and private Compose network (IN-2 to IN-5) | Member 2, with all |
| 5 | Independent detection evaluation (DT-6) | Members 3 and 4 |
| 6 | Data origin tracking (GW-8) | Members 2 and 4 |
| 7 | Agent and policy management screens (UI-5, UI-9) | Member 1 |

## 13. Completion criteria

| # | Criterion | Status |
| --- | --- | --- |
| 1 | An agent uses protected tools through the MCP gateway | Open |
| 2 | Tool calls are intercepted before execution | Done over HTTP |
| 3 | Untrusted content can be analyzed | Done |
| 4 | The policy engine makes authorization decisions | Done |
| 5 | Unauthorized operations are blocked | Done |
| 6 | Operations that need approval wait for a person | Done |
| 7 | Approvals are checked before execution | Done |
| 8 | Sensitive-data risks are handled | Done, within the detector's rules |
| 9 | Security events are stored and auditable | Done |
| 10 | The frontend displays backend data | Done |
| 11 | Attack scenarios can be demonstrated | Done |
| 12 | All four components work as one system | Done locally |
| 13 | PostgreSQL runs reliably through Docker | Done |
| 14 | The team has a reproducible integrated environment | Partial |
| 15 | Deployment instructions and Docker setup are documented | Partial |

## 14. Final demonstration

1. Connect an agent through MCP and run a normal document search. It is allowed.
2. Have the agent fetch a page with hidden instructions. The output is withheld.
3. Attempt to email a secret and read a system file. Both are blocked.
4. Request a payment. Approve it, run it once, then show that a second run fails.
5. Stop the detector and repeat the search. It is blocked.
6. Trace the events in Audit Logs.

Steps 2 to 6 work today from the simulator and dashboard, with the second run in step 4 shown through the API. Step 1 needs GW-1; the search itself already runs from the simulator.

## 15. Risks

| Risk | Response |
| --- | --- |
| New or translated attacks evade the detection rules | Keep permissions independent of detection; complete DT-6 |
| An agent reaches tools directly | Keep tool ports private (IN-5) |
| A detector outage blocks useful work | Add health checks; allow the fallback to be configured |
| Members change shared contracts separately | Review contract and Compose changes together before merging |
| Reviewers approve without reading | Show exact arguments, evidence and expiry |

## 16. Decisions needed

| Decision | Recommendation | Owner |
| --- | --- | --- |
| Extend or replace the rule-based detector | Extend it; add a model only if DT-6 shows it helps | Member 3 |
| What happens when detection is down | Keep BLOCK | Members 2 and 4 |
| Approval lifetime | Keep 15 minutes for the MVP | Member 4 |
| Which agent to use in the final demo | Choose one that already supports MCP | Member 2 |
| Where to host the final system | Decide after the Compose setup works | All |
