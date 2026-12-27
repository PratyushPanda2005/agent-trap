# AgentTrap: Product Requirements Document

| | |
| --- | --- |
| Version | 1.1 |
| Date | December 27, 2026 |
| Based on | Complete Project Implementation Plan |
| Status describes | Branch `feat/end-to-end-flow`, combined with `main` at `d2d53c4`; not yet reviewed or merged |

## 1. Summary

AgentTrap is a runtime security gateway for autonomous AI agents. It protects them from indirect prompt injection, unauthorized tool use and sensitive-data theft. Every tool call is analyzed for threats, checked against policy, and then allowed, blocked or held for a person. Results are inspected before the agent sees them, and every decision is recorded.

**Where the project stands:** agents connect over MCP, one command starts the whole system in Docker, and people sign in with Clerk under named roles. Two gaps remain:

1. **Detection has not been measured independently.** The test attacks were written by the project.
2. **It is not hosted anywhere.** It runs on one machine.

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
| Detection engine, `detection-service/` | Member 3 | Python, FastAPI, ONNX model | Classify threats, score risk, explain | Authorize or run tools |
| Policy engine, `policy/` | Member 4 | TypeScript module | Return ALLOW, BLOCK or APPROVAL_REQUIRED | Depend on a network or database |
| Mock tools, `mock-mcp-server/` | Member 2 | MCP TypeScript SDK | Provide safe, repeatable tools | Touch real systems |

**Decision:** the policy engine stays an in-process module. It is a pure function, so a separate service would add a network failure point without a benefit.

## 6. Functional requirements

Status: **Done** means built and tested, **Partial** means some of it is missing, **Open** means not started.

### Gateway (Member 2)

| ID | Requirement | Status |
| --- | --- | --- |
| GW-1 | Accept agent connections as an MCP server | Done, over HTTP and stdio |
| GW-2 | Intercept tool calls over HTTP before they run | Done |
| GW-3 | Forward allowed calls to downstream MCP tools | Done |
| GW-4 | Keep agent and session context | Done |
| GW-5 | Derive the protected resource from the real arguments; ignore caller-supplied resources and risk scores | Done |
| GW-6 | Inspect tool output and withhold it if unsafe | Done |
| GW-7 | Handle detector and tool failures without running or releasing anything unsafe | Done |
| GW-8 | Track where data came from across calls in a session | Done |

GW-8 matters because an agent can read untrusted text in one call and act on it in the next. After a session meets secrets or hostile content, it can send only to approved domains until an operator starts a new session.

### Detection (Member 3)

| ID | Requirement | Status |
| --- | --- | --- |
| DT-1 | Detect prompt injection and malicious instructions | Done, rules plus a local language model |
| DT-2 | Detect secrets, card numbers and US Social Security numbers | Done, rule-based |
| DT-3 | Return category, 0 to 100 score, explanation and evidence | Done |
| DT-4 | Analyze both requests and tool output | Done |
| DT-5 | Accept agent and session IDs as context | Done |
| DT-6 | Measure false positives and false negatives on an independent test set | Open |

The language model alone cannot block a request: it asks for review, and a rule must agree before a request is called malicious. A result that only the model suspects is withheld. On 13 harmless mock results it withheld 1 at the strict setting used in Compose and 6 at its default. The strict setting missed 1 of 4 reworded attacks that the default caught. Member 3 should confirm the setting.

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
| AP-5 | Verify who the reviewer is | Done, with Clerk |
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
| Input | `request_id`, `agent_id`, `session_id`, `stage` (`pre_execution` or `post_execution`), `tool_name`, `arguments`, `resource?`, `untrusted_content?` |
| Output | `request_id`, `is_malicious`, `threat_categories`, `risk_score`, `severity`, `explanation`, `detected_data` (`type`, `matched_text`, `location`) |

Threat categories: `prompt_injection`, `data_exfiltration`, `unauthorized_instruction`, `sensitive_data_exposure`, `tool_misuse`.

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

| Service | Port on this machine | Container port | Status |
| --- | --- | --- | --- |
| Dashboard | 8080 | 80 | Done |
| Backend and MCP gateway | 5050 | 5050 | Done |
| PostgreSQL 17 | 5432 | 5432 | Done; published for local development |
| Detection engine | None | 8000 | Done; `npm run services` publishes 8000 for development |
| Mock MCP server | None | 5002 | Done |

`npm run stack` creates the keys, builds the images and starts everything in order. All ports are limited to this machine.

| ID | Requirement | Status |
| --- | --- | --- |
| IN-1 | Database survives a container restart | Done |
| IN-2 | Backend container that includes the policy module | Done |
| IN-3 | One Compose command starts the backend, detector, tools and database in the right order | Done |
| IN-4 | Containers use service names, such as `http://detection:8000` and `http://mock-mcp-server:5002/mcp` | Done |
| IN-5 | Only the backend, and the frontend if included, are reachable from outside | Partial; PostgreSQL is also published, on this machine only |
| IN-6 | Secrets stay out of images and Git | Done |
| IN-7 | Local and Compose startup are both documented | Done |

IN-5 is a security requirement. If the mock tool port is published, an agent can call the tools directly and bypass the gateway.

Main settings are `DATABASE_URL`, `DETECTION_SERVICE_URL`, `MOCK_MCP_URL`, `FRONTEND_URL`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `ADMIN_EMAILS`, `API_KEY`, `AGENT_KEYS`, `ALLOWED_EGRESS_DOMAINS`, `DETECTION_UNAVAILABLE_DECISION`, `APPROVAL_TTL_MINUTES` and `VITE_API_URL`.

## 10. Security requirements

| ID | Requirement | Status |
| --- | --- | --- |
| SEC-1 | No route from an agent to a tool except through the gateway | Done in Docker |
| SEC-2 | Treat tool output as untrusted | Done |
| SEC-3 | Never authorize on risk score alone | Done |
| SEC-4 | Validate approved requests again before running | Done |
| SEC-5 | Require sign-in for the dashboard and API | Done, with Clerk; a shared key is the fallback |
| SEC-6 | Use separate roles for agents, reviewers and administrators; an agent cannot approve its own request | Done: agent, reviewer and administrator |
| SEC-7 | Restrict direct event creation (`POST /api/events`) to trusted callers | Done |
| SEC-8 | Show untrusted content as plain text | Done |

Before running AgentTrap on a network, add HTTPS, change the database password and use a Clerk production instance.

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

On December 27, 2026, with the real detector in Docker, all 9 simulator scenarios gave the expected decision: 6 of 6 attacks were stopped and 0 of 3 harmless calls were blocked. The project wrote these scenarios, so they prove the pipeline works, not that detection generalizes. DT-6 covers that.

## 12. Delivery plan

| Phase | Outcome | Status | Remaining work |
| --- | --- | --- | --- |
| 1. Foundation | Components and contracts in place | Partial | Team sign-off on contracts |
| 2. Initial components | Each component works alone | Done | None |
| 3. Mock tools and data | Tools work and events are stored | Done | None |
| 4. MCP gateway | An agent connects through AgentTrap | Done | None |
| 5. Detection integration | Threats are analyzed and visible | Partial | DT-6 |
| 6. Policy integration | Decisions are enforced | Partial | UI-9 |
| 7. Controlled execution | Data flow is protected | Done | None |
| 8. Human approval | Held calls are reviewed safely | Done | None |
| 9. Audit and analytics | Dashboard shows backend data | Done | None |
| 10. Attack validation | Scenarios run through the real pipeline | Partial | Approval-tampering scenario, DT-6 |
| 11. Full integration | One reproducible environment | Done | None |
| 12. Deployment and demo | Deployed, documented and rehearsed | Partial | Hosting, demo rehearsal |

### Next steps, in order

| Priority | Work | Owner |
| --- | --- | --- |
| 1 | Review and merge the integration branch | All |
| 2 | Independent detection evaluation (DT-6) | Members 3 and 4 |
| 3 | Agent and policy management screens (UI-5, UI-9) | Member 1 |
| 4 | Hosting and demo rehearsal | All |

## 13. Completion criteria

| # | Criterion | Status |
| --- | --- | --- |
| 1 | An agent uses protected tools through the MCP gateway | Done |
| 2 | Tool calls are intercepted before execution | Done over HTTP and MCP |
| 3 | Untrusted content can be analyzed | Done |
| 4 | The policy engine makes authorization decisions | Done |
| 5 | Unauthorized operations are blocked | Done |
| 6 | Operations that need approval wait for a person | Done |
| 7 | Approvals are checked before execution | Done |
| 8 | Sensitive-data risks are handled | Done, within the detector's rules |
| 9 | Security events are stored and auditable | Done |
| 10 | The frontend displays backend data | Done |
| 11 | Attack scenarios can be demonstrated | Done |
| 12 | All four components work as one system | Done |
| 13 | PostgreSQL runs reliably through Docker | Done |
| 14 | The team has a reproducible integrated environment | Done |
| 15 | Deployment instructions and Docker setup are documented | Done for Docker and local use |

## 14. Final demonstration

1. Connect an agent through MCP and run a normal document search. It is allowed.
2. Have the agent fetch a page with hidden instructions. The output is withheld.
3. Attempt to email a secret and read a system file. Both are blocked.
4. Request a payment. Approve it, run it once, then show that a second run fails.
5. Stop the detector and repeat the search. It is blocked.
6. Trace the events in Audit Logs.

All six steps work today. Use a separate agent, or start a new session, after step 2: that session can no longer fetch or send outside.

## 15. Risks

| Risk | Response |
| --- | --- |
| New or translated attacks evade the detection rules | Keep permissions independent of detection; complete DT-6 |
| An agent reaches tools directly | Tool ports are private in Docker; keep them that way |
| A detector outage blocks useful work | Add health checks; allow the fallback to be configured |
| Members change shared contracts separately | Review contract and Compose changes together before merging |
| Reviewers approve without reading | Show exact arguments, evidence and expiry |

## 16. Decisions needed

| Decision | Recommendation | Owner |
| --- | --- | --- |
| How strict the detection model should be | Keep 0.001 until DT-6 gives better evidence | Member 3 |
| What happens when detection is down | Keep BLOCK | Members 2 and 4 |
| Approval lifetime | Keep 15 minutes for the MVP | Member 4 |
| Which agent to use in the final demo | Choose one that already supports MCP | Member 2 |
| Where to host the final system | Decide after the Compose setup works | All |
