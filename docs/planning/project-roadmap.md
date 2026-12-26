
# AgentTrap — Project Roadmap

| Field | Details |
|---|---|
| Document Type | Project Implementation Roadmap |
| Version | 1.0 |
| Project | AgentTrap |
| Scope | Complete project |
| Owners | All four development members |
| Primary Reference | `docs/product/PRD-v1.0.md` |

---

## 1. Purpose

This document defines the complete implementation roadmap for AgentTrap.

It establishes the development sequence, responsibilities of each team member, integration dependencies, milestones, and completion criteria required to build the complete system.

The roadmap covers:

- Frontend development.
- Backend and MCP gateway development.
- AI-based threat detection.
- Deterministic policy enforcement.
- Database and persistence.
- Human approval workflows.
- Security monitoring and audit logging.
- Docker-based development and deployment.
- Integration, testing and final demonstration.

### 1.1 Relationship with the PRD

The Product Requirements Document (`docs/product/PRD-v1.0.md`) is the authoritative source for AgentTrap's functional and non-functional requirements.

This roadmap explains how those requirements will be implemented.

If a conflict arises between this roadmap and the PRD, the team must review and resolve it before implementation.

### 1.2 Related Documents

| Document | Purpose |
|---|---|
| `../product/PRD-v1.0.md` | Product requirements |
| `backend-engineering-plan.md` | Detailed backend implementation |
| `implementation-status.md` | Current implementation progress |
| `../architecture/system-overview.md` | System architecture |
| `../architecture/request-lifecycle.md` | Tool-call processing lifecycle |
| `../architecture/database-design.md` | Database structure |
| `../architecture/deployment-architecture.md` | Deployment architecture |
| `../api/backend-api.md` | Backend REST API |
| `../api/detection-api.md` | Detection service interface |
| `../api/policy-contract.md` | Policy engine interface |

---

## 2. Project Objective

AgentTrap is a runtime security gateway for autonomous AI agents.

It protects agents from indirect prompt injection, unauthorized tool execution and sensitive-data exfiltration.

The system places a security enforcement layer between AI agents and the external tools they use.

The intended workflow is:

1. An AI agent connects to AgentTrap through MCP.
2. The gateway intercepts protected tool calls.
3. The detection engine analyzes relevant requests and untrusted content.
4. The policy engine evaluates permissions and security restrictions.
5. The backend enforces the authorization decision.
6. Authorized operations are forwarded to downstream tools.
7. Tool outputs are inspected before being returned to the agent.
8. Security events, decisions and execution outcomes are recorded.
9. The frontend provides monitoring, approvals, analytics and audit visibility.

The final system must provide an integrated and reproducible security workflow rather than a collection of independently working components.

---

## 3. Team Responsibilities

AgentTrap is divided into four primary development responsibilities.

### 3.1 Member 1 — Frontend

**Primary ownership:** User interface and security dashboard.

Technology:

- React
- TypeScript
- Vite
- Recharts
- CSS / Tailwind

Responsibilities:

- Maintain the landing page.
- Develop the security dashboard.
- Implement overview metrics and charts.
- Implement Live Monitor.
- Implement agent management views.
- Display threats and security events.
- Implement the approvals interface.
- Implement policy management screens.
- Implement audit logs.
- Integrate the attack simulator with backend APIs.
- Connect frontend pages to backend endpoints.
- Implement authentication-related UI.
- Maintain responsive layouts.
- Optionally containerize the frontend.

Development rules:

- Preserve the existing frontend implementation.
- Keep demo data available for standalone development.
- Introduce backend integration progressively.
- Do not implement security authorization in the frontend.
- Do not connect directly to downstream MCP tools.
- Keep API communication separate from UI presentation logic.

### 3.2 Member 2 — Backend and MCP Gateway

**Primary ownership:** Backend services, orchestration, gateway, execution and persistence.

Technology:

- Node.js 24 LTS
- TypeScript
- Express
- PostgreSQL 17
- Prisma ORM
- MCP TypeScript SDK
- Zod
- Docker

Responsibilities:

- Establish the backend project.
- Implement REST APIs.
- Design the database schema.
- Configure Prisma and migrations.
- Implement the agent-facing MCP server.
- Implement downstream MCP client connectivity.
- Intercept protected tool calls.
- Integrate the detection engine.
- Integrate the policy engine.
- Enforce authorization decisions.
- Control downstream tool execution.
- Inspect tool outputs.
- Implement approval management.
- Implement audit logging and analytics.
- Implement authentication and access control.
- Coordinate Docker Compose infrastructure.
- Perform backend integration and security testing.

### 3.3 Member 3 — Detection Engine

**Primary ownership:** AI-based threat and sensitive-data detection.

Technology:

- Python
- FastAPI
- Suitable NLP/ML models and detection techniques
- Docker

Responsibilities:

- Detect indirect prompt injection.
- Identify malicious instructions.
- Detect sensitive information.
- Classify threats.
- Calculate risk scores.
- Generate detection explanations.
- Return supporting indicators.
- Implement the detection API.
- Support analysis of incoming requests.
- Support analysis of tool outputs.
- Evaluate detection performance.
- Measure false positives and false negatives.
- Optionally containerize the detection service.

The detection engine provides findings to the backend. It does not independently authorize or execute tool operations.

### 3.4 Member 4 — Policy and Security

**Primary ownership:** Deterministic authorization and security validation.

Technology:

- TypeScript
- Node.js-compatible module
- Appropriate testing tools

Responsibilities:

- Define agent permissions.
- Define tool permissions.
- Define resource restrictions.
- Implement deterministic authorization rules.
- Implement `ALLOW`, `BLOCK` and `APPROVAL_REQUIRED`.
- Define mandatory approval conditions.
- Define policy precedence.
- Create attack scenarios.
- Implement policy unit tests.
- Validate authorization behavior.
- Test policy bypass attempts.
- Assist with end-to-end security testing.

**Architecture decision:** The policy engine is an in-process TypeScript module within the backend. It is independently testable but is not a separate microservice.

---

## 4. Project-Wide Development Principles

### 4.1 Architecture

1. The backend is the central orchestration and enforcement layer.
2. Protected agent tool calls must pass through the gateway.
3. Detection and authorization are separate responsibilities.
4. The detection engine provides findings, not authorization.
5. The policy engine makes deterministic decisions.
6. Only authorized operations can reach downstream tools.
7. Tool outputs must be inspected before being returned to agents.
8. The frontend must use documented backend APIs.
9. All security-relevant operations must be auditable.
10. Services should remain independently testable.

### 4.2 Docker and Infrastructure

Docker is a shared development and deployment tool.

The team will adopt containerization progressively.

| Component | Intended approach |
|---|---|
| PostgreSQL | Docker Compose from the beginning |
| Backend | Local development initially; Docker container for integrated deployment |
| Detection engine | Local development initially; Docker container for integration |
| Mock MCP server | Local development initially; Docker container where useful |
| Frontend | Local development initially; optional Docker container |
| Policy engine | Included within backend |

Project-wide rules:

- Maintain a root-level `docker-compose.yml`.
- Use named volumes for persistent PostgreSQL data.
- Use environment variables for configuration.
- Never commit secrets.
- Use service names for internal Docker communication.
- Add health checks.
- Avoid exposing internal services unnecessarily.
- Keep local development possible.
- Avoid unnecessary infrastructure such as Kubernetes, Redis and Kafka.

### 4.3 Integration

- Agree on shared contracts before integration.
- Use consistent field names and status values.
- Validate incoming service responses.
- Handle timeouts and service failures.
- Test each integration independently.
- Coordinate changes to shared contracts.
- Document service ports and environment variables.
- Verify local and Docker networking separately.

### 4.4 Security

- Do not allow direct agent access to downstream tools.
- Treat external content and tool outputs as untrusted.
- Never authorize operations based only on a risk score.
- Validate permissions and resource restrictions.
- Bind approvals to exact requests.
- Expire stale approvals.
- Revalidate operations after approval.
- Prevent duplicate execution.
- Fail closed when required security checks fail.
- Protect logs and API responses from sensitive-data leakage.
- Enforce authentication and role-based access control.

### 4.5 Git Collaboration

- Keep `main` stable.
- Use feature branches.
- Use pull requests for integration.
- Review shared changes before merging.
- Coordinate changes to APIs and shared types.
- Keep environment files out of Git.
- Do not commit dependencies, generated files or local database data.
- Update documentation when significant behavior changes.

---

## 5. System Components

| Component | Directory | Owner | Main responsibility |
|---|---|---|---|
| Frontend | `frontend/` or existing frontend root | Member 1 | Dashboard and user interaction |
| Backend | `backend/` | Member 2 | API, gateway, execution and persistence |
| Detection | `detection/` | Member 3 | Threat analysis |
| Policy | `policy/` | Member 4 | Deterministic authorization |
| Mock MCP tools | `mock-mcp-server/` | Member 2 | Simulated downstream tools |

The actual repository structure must be verified before moving existing frontend files. The directory names above describe the intended logical boundaries, not an instruction to rewrite the existing frontend structure.

### 5.1 Communication Flow

| From | To | Communication |
|---|---|---|
| AI Agent | Backend MCP Gateway | MCP |
| Backend | Detection Engine | Internal HTTP |
| Backend | Policy Engine | In-process TypeScript function |
| Backend | Mock MCP Server | MCP |
| Backend | PostgreSQL | Prisma |
| Frontend | Backend | REST API |

The backend must preserve the agent and session context throughout the request lifecycle.

---

## 6. Implementation Phases

The project will be developed in twelve phases.

Some phases can overlap when their dependencies and integration contracts have been agreed upon.

### Phase 1 — Project Foundation and Architecture

**Objective:** Establish development environments, component boundaries and shared interfaces.

Member 1:
- Review and stabilize the existing frontend.
- Identify frontend data requirements.
- Maintain the demo data provider.
- Define backend integration requirements.

Member 2:
- Initialize the backend.
- Configure Node.js, TypeScript and Express.
- Configure PostgreSQL and Prisma.
- Run PostgreSQL through Docker Compose.
- Establish backend health checks.

Member 3:
- Initialize the Python detection service.
- Configure FastAPI.
- Define detection input and output structures.

Member 4:
- Define policy categories.
- Define authorization decisions.
- Draft permissions and resource restrictions.
- Establish the policy module structure.

Joint tasks:
- Agree on architecture.
- Define shared data models.
- Agree on integration contracts.
- Establish Git workflow.
- Configure development environments.
- Establish root Docker Compose configuration.

**Deliverables:**
- Development foundation.
- Shared interface definitions.
- PostgreSQL Docker setup.
- Initial architecture documentation.

**Exit criteria:**
- Each component can start independently.
- PostgreSQL is accessible.
- Integration contracts are agreed upon.

### Phase 2 — Initial Functional Components

**Objective:** Build independently testable functionality.

Member 1:
- Stabilize dashboard pages.
- Establish a data-provider abstraction.
- Prepare backend API integration.

Member 2:
- Design the initial database schema.
- Implement Prisma connectivity.
- Build initial REST APIs.
- Prepare seed data.

Member 3:
- Implement initial prompt injection detection.
- Build `/analyze`.
- Return classification and risk information.
- Create detection tests.

Member 4:
- Implement initial policy evaluation.
- Define basic permissions.
- Return structured authorization decisions.
- Create policy tests.

**Deliverables:**
- Functional frontend.
- Backend API foundation.
- Initial detection endpoint.
- Independently testable policy module.

**Exit criteria:**
Each component performs its primary responsibility independently and has basic tests.

### Phase 3 — Mock MCP Tools and Data Integration

**Objective:** Establish controlled downstream tools for development.

Member 1:
- Prepare UI for real event data.
- Map dashboard fields to backend responses.

Member 2:
- Implement mock MCP tools.
- Define tool input schemas.
- Prepare deterministic test data.
- Implement backend-to-tool-server communication.
- Persist tool-call records.

Member 3:
- Test detection against mock emails and documents.
- Refine detection responses.

Member 4:
- Define mock-tool security policies.
- Create normal and malicious operation scenarios.

**Deliverables:**
- Mock MCP server.
- Agreed tool schemas.
- Repeatable test data.
- Initial tool-call tests.

**Exit criteria:**
The backend communicates with mock tools and records their operations.

### Phase 4 — MCP Gateway

**Objective:** Establish AgentTrap as the MCP gateway between agents and downstream tools.

Member 1:
- Prepare Live Monitor for real events.
- Display agent activity and status.

Member 2:
- Implement the agent-facing MCP server.
- Implement downstream MCP client connectivity.
- Expose protected tools.
- Intercept agent tool calls.
- Preserve agent and session context.
- Forward permitted calls.

Member 3:
- Support gateway detection requirements.

Member 4:
- Support gateway authorization requirements.

**Deliverables:**
- Agent-facing MCP server.
- Downstream MCP client.
- Protected tool discovery and execution.
- MCP integration tests.

**Exit criteria:**
An AI agent can connect to AgentTrap through MCP and invoke protected tools through the gateway.

### Phase 5 — Detection Integration

**Objective:** Integrate threat analysis into the request lifecycle.

Member 1:
- Display real threat information.
- Display risk scores and explanations.

Member 2:
- Integrate the detection API.
- Send request context and untrusted content.
- Store detection results.
- Handle timeouts and failures safely.

Member 3:
- Improve prompt injection detection.
- Add threat classification.
- Implement sensitive-data detection.
- Support tool-output analysis.
- Evaluate detection quality.

Member 4:
- Review threat categories.
- Define policy mappings for detection results.

**Deliverables:**
- Integrated detection API.
- Stored threat analysis.
- Dashboard threat visibility.
- Detection integration tests.

**Exit criteria:**
Relevant requests and tool outputs can be analyzed, and findings are available to the policy engine.

### Phase 6 — Policy and Authorization

**Objective:** Enforce deterministic authorization decisions.

Member 1:
- Display `ALLOW`, `BLOCK` and `APPROVAL_REQUIRED`.
- Integrate policy management screens.

Member 2:
- Integrate the policy module.
- Enforce authorization decisions.
- Record policy outcomes.
- Prevent execution before authorization.

Member 3:
- Refine detection responses needed by policy evaluation.

Member 4:
- Implement permission checks.
- Implement resource restrictions.
- Implement risk-based rules.
- Define policy precedence.
- Test bypass attempts.

**Deliverables:**
- Integrated policy module.
- Deterministic decisions.
- Policy tests.

**Exit criteria:**
Protected operations are allowed, blocked or held for approval according to the agreed policies.

### Phase 7 — Controlled Execution and Sensitive-Data Protection

**Objective:** Secure both incoming requests and outgoing tool results.

Member 1:
- Display execution outcomes.
- Display sensitive-data alerts.

Member 2:
- Execute only authorized operations.
- Inspect tool outputs.
- Maintain data provenance.
- Record execution results.
- Prevent duplicate execution.

Member 3:
- Improve sensitive-data detection.
- Support tool-output analysis.

Member 4:
- Define data-flow restrictions.
- Define destination restrictions.
- Validate exfiltration prevention.

**Deliverables:**
- Controlled execution.
- Tool-output inspection.
- Data provenance.
- Sensitive-data protection tests.

**Exit criteria:**
Unauthorized operations are prevented, and unsafe tool outputs are withheld.

### Phase 8 — Human Approval Workflow

**Objective:** Implement secure human review.

Member 1:
- Connect the Approvals page to backend APIs.
- Implement approve and deny interactions.
- Display approval details and status.

Member 2:
- Implement approval persistence.
- Build approval APIs.
- Bind approvals to exact requests.
- Implement expiration and revalidation.
- Prevent duplicate execution.
- Enforce reviewer authentication.

Member 3:
- Provide relevant detection context.

Member 4:
- Define approval conditions.
- Test approval bypass attempts.

**Deliverables:**
- Approval APIs.
- Reviewer workflow.
- Approval security tests.
- Approval audit records.

**Exit criteria:**
Only valid approvals can authorize the corresponding operation.

### Phase 9 — Audit Logs and Analytics

**Objective:** Make security decisions and execution activity observable.

Member 1:
- Connect dashboard charts to backend data.
- Integrate audit logs.
- Implement filters and time windows.

Member 2:
- Implement audit APIs.
- Implement analytics APIs.
- Persist security and execution events.
- Add filtering and pagination.

Member 3:
- Provide threat statistics.

Member 4:
- Validate policy decision records.

**Deliverables:**
- Audit records.
- Analytics APIs.
- Backend-powered dashboard.
- Filtering tests.

**Exit criteria:**
Security decisions and execution outcomes are persistently recorded and accessible through the dashboard.

### Phase 10 — Attack Simulation and Security Validation

**Objective:** Validate the system using repeatable adversarial scenarios.

Member 1:
- Connect attack simulation to backend APIs.
- Display simulation outcomes.

Member 2:
- Ensure simulations use the actual backend security pipeline.
- Verify event persistence.

Member 3:
- Evaluate detection performance.
- Measure false positives and false negatives.
- Refine detection.

Member 4:
- Design attack scenarios.
- Validate authorization boundaries.
- Test bypass attempts.
- Test approval manipulation.

Required scenarios:

1. Prompt injection in an email.
2. Unauthorized file access.
3. Sensitive-data exfiltration.
4. High-risk tool execution.
5. Normal agent workflow.
6. Expired or manipulated approval.
7. Malicious instructions in tool output.

**Deliverables:**
- Repeatable attack scenarios.
- Security test results.
- Detection evaluation.
- Documented limitations.

**Exit criteria:**
The team can demonstrate normal and adversarial workflows through the actual security pipeline.

### Phase 11 — Full System Integration

**Objective:** Verify that all components work together.

Joint tasks:

- Test frontend-to-backend communication.
- Test backend-to-detection communication.
- Test backend-to-policy integration.
- Test MCP gateway connectivity.
- Test downstream MCP execution.
- Test approvals.
- Test audit logging.
- Test failure handling.
- Resolve integration defects.

Infrastructure tasks:

- Review Dockerfiles.
- Verify Compose networking.
- Verify environment variables.
- Configure health checks.
- Verify database persistence.
- Verify internal service isolation.
- Test clean startup from a fresh clone.

**Deliverables:**
- Integrated application.
- Integration tests.
- Reproducible Compose environment.
- Verified setup instructions.

**Exit criteria:**
All major features work together, and another developer can reproduce the environment.

### Phase 12 — Deployment and Final Demonstration

**Objective:** Prepare the system for presentation and deployment.

Member 1:
- Finalize frontend responsiveness.
- Polish dashboard visualizations.
- Prepare frontend deployment.

Member 2:
- Prepare backend deployment.
- Configure database connectivity.
- Verify MCP operation.
- Finalize orchestration and persistence.

Member 3:
- Prepare detection deployment.
- Verify endpoint connectivity.
- Document dependencies and configuration.

Member 4:
- Finalize policy rules.
- Prepare security scenarios.
- Document security guarantees and limitations.

Joint tasks:
- Prepare architecture diagrams.
- Prepare demonstration scenarios.
- Finalize technical documentation.
- Finalize selected Dockerfiles and Compose configuration.
- Verify deployment.
- Rehearse the complete demonstration.

**Deliverables:**
- Deployable application.
- Complete documentation.
- Demonstration scenarios.
- Deployment instructions.
- Final security validation results.

**Exit criteria:**
The system is documented, reproducible and demonstrable in the agreed environment.

---

## 7. Integration Dependencies

The following dependencies determine the implementation order.

| Dependency | Required before |
|---|---|
| Shared data models | Database/API integration |
| Detection contract | Backend detection integration |
| Policy contract | Backend authorization integration |
| Mock tool schemas | MCP gateway integration |
| MCP gateway | Full protected agent workflow |
| Output inspection | Complete data-flow protection |
| Approval contract | Approval workflow integration |
| Backend APIs | Frontend production-data integration |
| Docker service configuration | Integrated Compose environment |
| Integration tests | Final deployment verification |

Parallel development is encouraged, but shared interfaces must be agreed upon before dependent implementations are finalized.

---

## 8. Docker and Deployment Roadmap

Containerization will be introduced progressively.

### Initial development

- Run PostgreSQL using Docker Compose.
- Run frontend locally.
- Run backend locally.
- Run detection locally.
- Run policy within backend.
- Run mock MCP server locally where practical.

### Integration stage

- Add a Dockerfile for the backend.
- Add a Dockerfile for the detection engine.
- Add a Dockerfile for the mock MCP server.
- Update the root Docker Compose file.
- Configure internal service communication.
- Add health checks and persistent storage.

### Deployment stage

- Containerize the frontend if required by the hosting environment.
- Configure production environment variables.
- Configure persistent PostgreSQL storage.
- Verify private service networking.
- Verify health checks and restart behavior.
- Document deployment and operational procedures.

The policy engine remains part of the backend and does not require its own container.

---

## 9. Testing Strategy

Testing must cover three levels.

### 9.1 Unit Testing

Each component must have tests for its internal logic.

Examples:

- Frontend components and data transformations.
- Backend services and validation.
- Detection classification.
- Policy decisions and precedence.

### 9.2 Integration Testing

Verify communication and behavior across components.

Examples:

- Backend and PostgreSQL.
- Backend and detection.
- Backend and policy.
- Gateway and downstream MCP tools.
- Approval workflow.
- Frontend and backend APIs.

### 9.3 Security Testing

Test:

- Prompt injection.
- Unauthorized tool access.
- Resource restriction violations.
- Sensitive-data exfiltration.
- Unsafe tool outputs.
- Approval expiration.
- Approval manipulation.
- Duplicate execution.
- Service failures.
- Authentication and authorization boundaries.
- Gateway bypass attempts.

Detection quality must be measured using an independent evaluation dataset, not only the built-in attack simulator.

---

## 10. Project Completion Criteria

The project is complete when:

1. AI agents can connect through the MCP gateway.
2. Protected tool calls are intercepted.
3. Relevant content is analyzed for threats.
4. Authorization decisions are deterministic.
5. Unauthorized operations are blocked.
6. Approval-required operations wait for human review.
7. Approvals are validated against exact requests.
8. Sensitive-data risks are detected and handled.
9. Tool outputs are inspected before returning to agents.
10. Relevant data provenance is maintained.
11. Security events and execution outcomes are auditable.
12. Authentication and access control are implemented.
13. The frontend displays actual backend data.
14. Attack scenarios can be demonstrated.
15. All components work together.
16. PostgreSQL runs through Docker.
17. The integrated environment is reproducible.
18. Setup, testing and deployment instructions are documented.
19. Security limitations and test results are recorded.

Completion must be supported by implementation evidence and tests.

---

## 11. Final Demonstration Scenarios

The final demonstration should include:

| Scenario | Expected outcome |
|---|---|
| Normal document search | Allowed |
| Prompt injection in email content | Malicious content detected and unsafe operation prevented |
| Unauthorized file access | Blocked |
| Sensitive information sent externally | Blocked |
| High-risk operation | Approval required |
| Valid approval | Exact operation executed once |
| Reused approval | Rejected |
| Detection service unavailable | Fail-closed behavior |
| Audit inspection | Complete relevant event history visible |

All scenarios must use the actual integrated security workflow, not only frontend mock data.

---

## 12. Project Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Detection misses new attack patterns | Independent evaluation and deterministic authorization |
| Gateway bypass | Keep downstream tools private |
| Detection service unavailable | Fail closed |
| Shared API contracts diverge | Review and version interface changes |
| Approval used for modified arguments | Bind approval to exact request |
| Duplicate operations | Idempotency and one-time execution |
| Sensitive data leaks through logs | Mask sensitive values and restrict log access |
| Different developer environments | Shared Docker Compose and setup documentation |
| Outdated completion claims | Maintain a separate implementation-status document |

---

## 13. Development and Documentation Maintenance

This roadmap defines the intended implementation strategy and should not be used as a live task tracker.

The team must maintain `implementation-status.md` separately.

Update this roadmap when there are significant changes to:

- Project architecture.
- Team responsibilities.
- Technology choices.
- Shared integration contracts.
- Phase sequence.
- Major dependencies.
- Completion criteria.

Update the PRD only through the team's agreed product-requirement revision process.

Keep the roadmap focused on implementation strategy rather than duplicating detailed API schemas, database definitions or daily progress updates.

---

## 14. Final Development Principle

AgentTrap is not complete merely because its frontend, backend, detection engine and policy module work independently.

They must operate together as one reproducible security system.

The final objective is to ensure that every protected tool operation passes through a traceable workflow of interception, analysis, authorization, controlled execution, output inspection and audit logging.
