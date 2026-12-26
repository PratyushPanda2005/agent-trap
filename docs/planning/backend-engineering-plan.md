
# AgentTrap — Backend Engineering Plan

| Field | Details |
|---|---|
| Document Type | Backend Engineering Plan |
| Version | 1.0 |
| Project | AgentTrap |
| Owner | Member 2 — Backend |
| Runtime | Node.js 24 LTS |
| Language | TypeScript |
| Database | PostgreSQL 17 |
| ORM | Prisma |
| API Framework | Express.js |

---

## 1. Objective

Build the backend infrastructure for AgentTrap, a runtime security gateway that protects AI agents from indirect prompt injection, unauthorized tool execution and sensitive-data exfiltration.

The backend acts as the central orchestration and enforcement layer between:

- AI agents.
- Downstream MCP tool servers.
- Python-based threat detection service.
- TypeScript policy engine.
- PostgreSQL database.
- React frontend.

Its primary responsibilities are to:

1. Receive and intercept protected agent tool calls.
2. Validate tool requests and maintain agent/session context.
3. Analyze relevant content using the detection service.
4. Evaluate authorization through the deterministic policy engine.
5. Enforce `ALLOW`, `BLOCK` or `APPROVAL_REQUIRED` decisions.
6. Execute only authorized downstream tool operations.
7. Inspect tool outputs before returning them to agents.
8. Manage human approval workflows.
9. Persist security events, decisions and execution records.
10. Expose REST APIs for the frontend.
11. Maintain a reproducible development and deployment environment.

The backend must remain the central enforcement point. Agents must not be able to bypass it and access protected downstream tools directly.

---

## 2. Technology Stack

| Component | Technology | Purpose |
|---|---|---|
| Runtime | Node.js 24 LTS | Backend execution |
| Language | TypeScript | Type-safe backend development |
| API framework | Express.js | REST APIs |
| Database | PostgreSQL 17 | Persistent application data |
| ORM | Prisma | Database access and migrations |
| Validation | Zod | Request and environment validation |
| Logging | Pino | Structured logging |
| Security middleware | Helmet | HTTP security headers |
| Environment configuration | dotenv | Environment variables |
| Agent/tool communication | MCP TypeScript SDK | MCP server and client |
| Detection service | Python + FastAPI | Threat analysis |
| Internal API communication | HTTP/JSON | Backend-to-detection communication |
| Containerization | Docker | Service packaging |
| Orchestration | Docker Compose | Local multi-service environment |
| Testing | Node.js test runner / suitable TypeScript testing tools | Unit and integration testing |

### 2.1 Architectural Decisions

- PostgreSQL is the primary persistent database.
- Prisma handles database access and schema migrations.
- PostgreSQL runs through Docker Compose during development.
- The policy engine is an in-process TypeScript module inside the backend.
- The detection engine remains a separate Python service.
- Express handles dashboard REST APIs.
- MCP is used for agent-to-gateway and gateway-to-tool communication.
- Docker is introduced progressively for services where it provides practical value.

The policy engine must not be deployed as a separate microservice for the current architecture. Keeping it in-process avoids unnecessary network communication and additional failure points.

---

## 3. Development Rules and Guidelines

These rules apply throughout backend development and integration.

### 3.1 Code Organization

1. Use TypeScript throughout the Node.js backend.
2. Follow a modular, layered architecture.
3. Separate routes, controllers, services, repositories, middleware and configuration.
4. Keep business logic out of route handlers.
5. Avoid unnecessarily large files and functions.
6. Use reusable utilities for common operations.
7. Keep the backend independently configurable and runnable.
8. Do not introduce unnecessary architectural complexity.
9. Keep Docker configuration separate from application logic.
10. Ensure individual modules can be tested independently.
11. Create folders as functionality is introduced rather than creating numerous empty placeholders.
12. Keep shared interfaces and types consistent across modules.

### 3.2 Database Rules

1. PostgreSQL is the primary persistent database.
2. PostgreSQL runs in Docker during development.
3. Prisma is used for database access and schema management.
4. Define relationships and constraints explicitly.
5. Use migrations for schema changes.
6. Store timestamps consistently in UTC.
7. Add indexes for frequently queried fields.
8. Never hardcode database credentials or secrets.
9. Keep credentials in environment variables.
10. Use Docker volumes to persist database data.
11. Never delete database volumes unintentionally.
12. Do not manually modify production database tables outside the migration workflow.
13. Use transactions where multiple related database operations must succeed or fail together.
14. Avoid storing unnecessary sensitive content in event records.

### 3.3 Docker Rules

Docker is a project-wide development and deployment tool, not just a PostgreSQL dependency.

1. PostgreSQL must run through Docker Compose from the beginning.
2. Other services may be containerized when useful.
3. Do not force every service into Docker during initial development.
4. Keep application source code independent of Docker.
5. Use `.dockerignore` to exclude unnecessary files.
6. Use environment variables for container configuration.
7. Never commit secret-containing environment files.
8. Use persistent volumes for data that must survive container recreation.
9. Use service names for communication between containers.
10. Configure health checks where appropriate.
11. Use suitable and lightweight base images.
12. Document Docker commands and service startup requirements.
13. Avoid unnecessary infrastructure such as Kubernetes, Redis and Kafka unless a real requirement emerges.

**Important:** Docker should simplify development and deployment, not introduce unnecessary complexity.

### 3.4 API Rules

1. Use REST APIs for frontend-backend communication.
2. Use consistent request and response structures.
3. Validate incoming request data using Zod.
4. Use appropriate HTTP status codes.
5. Implement centralized error handling.
6. Do not expose stack traces or internal errors to clients.
7. Do not expose secrets or sensitive internal information in responses.
8. Keep API contracts documented and consistent with frontend requirements.
9. Implement pagination, filtering and sorting where required.
10. Use consistent identifiers and ISO 8601 UTC timestamps.

### 3.5 Security Rules

1. Every protected agent tool call must pass through AgentTrap.
2. Agents must not directly access protected downstream tools.
3. Detection and authorization must remain separate responsibilities.
4. Never authorize an operation solely because an AI model returns a low risk score.
5. Apply deterministic policy checks before execution.
6. Inspect tool outputs and untrusted content, not only tool arguments.
7. Track data provenance across tool calls.
8. Bind human approvals to the exact agent, tool, arguments and relevant request context.
9. Reject expired or modified approval requests.
10. Revalidate requests after approval and before execution.
11. Prevent duplicate execution.
12. Maintain audit records for security decisions and tool execution.
13. Do not expose internal database or service ports unnecessarily.
14. Keep production secrets out of container images.
15. Fail closed when a required security check fails.

### 3.6 Integration Rules

1. Agree on shared data structures and API contracts before implementing integrations.
2. Use mocks when another service is not yet available.
3. Keep the detection engine independently testable.
4. Keep the policy engine independently testable.
5. Use internal HTTP communication between Node.js and Python.
6. Document service ports, environment variables and connectivity requirements.
7. Keep existing frontend demo data until real backend integration is stable.
8. Coordinate shared Docker Compose changes.
9. Ensure every service can be started and tested independently.
10. Test both local and containerized connectivity where applicable.

### 3.7 Git and Development Rules

1. Work on feature branches instead of directly changing shared main branches.
2. Make small, meaningful commits.
3. Do not commit `.env`, credentials or generated secrets.
4. Keep `.env.example` updated.
5. Run type checks and tests before merging.
6. Keep Dockerfiles, Compose configuration and `.dockerignore` files in version control.
7. Do not commit local database files or unnecessary generated artifacts.
8. Review changes to shared API contracts before merging.
9. Every phase must have a working, testable outcome.

---

## 4. Proposed Backend Architecture

The Node.js backend is the central gateway and orchestration service.

### 4.1 Main Components

| Component | Responsibility |
|---|---|
| REST API | Serves the React dashboard |
| MCP Gateway | Receives agent tool requests and forwards authorized requests |
| Detection Client | Communicates with the Python detection service |
| Policy Module | Runs deterministic authorization rules in-process |
| Tool Execution Service | Executes authorized downstream tool requests |
| Output Inspection | Analyzes tool results before returning them |
| Approval Service | Manages pending human approvals |
| Audit Service | Records security events and execution history |
| Analytics Service | Provides dashboard statistics |
| Database Layer | Uses Prisma to communicate with PostgreSQL |

### 4.2 High-Level Request Flow

```text
AI Agent
   |
   v
MCP Gateway
   |
   v
Request Validation
   |
   v
Detection Service
   |
   v
Policy Engine
   |
   v
Authorization Decision
   |
   +--------------------+
   |          |         |
 ALLOW      BLOCK    APPROVAL_REQUIRED
   |          |         |
   v          v         v
Execute     Reject   Approval Queue
   |                    |
   v                    v
Inspect Output      Human Decision
   |                    |
   v                    v
Return Result      Revalidate Request
                        |
                        v
                  Execute or Reject
   |
   v
Audit Logging
   |
   v
Frontend Dashboard
```

The actual implementation must ensure that no operation reaches a downstream tool before authorization.

### 4.3 Communication Architecture

| From | To | Communication |
|---|---|---|
| AI Agent | Backend MCP Gateway | MCP |
| Backend | Detection Engine | Internal HTTP |
| Backend | Policy Engine | In-process function call |
| Backend | Downstream MCP Server | MCP |
| Backend | PostgreSQL | Prisma |
| Frontend | Backend | REST API |

---

## 5. Backend Folder Structure

The backend should exist inside a dedicated `backend/` directory.

The root-level Docker Compose configuration coordinates the project's services.

```text
AgentTrap/
│
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   │
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   ├── database.ts
│   │   │   └── logger.ts
│   │   │
│   │   ├── routes/
│   │   │   ├── index.ts
│   │   │   ├── health.routes.ts
│   │   │   ├── agents.routes.ts
│   │   │   ├── events.routes.ts
│   │   │   ├── approvals.routes.ts
│   │   │   ├── policies.routes.ts
│   │   │   └── analytics.routes.ts
│   │   │
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   │
│   │   ├── middleware/
│   │   │   ├── error.middleware.ts
│   │   │   ├── not-found.middleware.ts
│   │   │   └── validation.middleware.ts
│   │   │
│   │   ├── modules/
│   │   │   ├── gateway/
│   │   │   ├── detection/
│   │   │   ├── policy/
│   │   │   ├── tools/
│   │   │   ├── approvals/
│   │   │   ├── audit/
│   │   │   └── analytics/
│   │   │
│   │   ├── types/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── server.ts
│   │
│   ├── tests/
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── tsconfig.json
│   └── README.md
│
├── detection/
│   └── ...
│
├── policy/
│   └── ...
│
├── mock-mcp-server/
│   └── ...
│
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

The structure is illustrative. Create directories when their corresponding implementation begins.

The existing frontend should be preserved. Its current root-level location should not be changed merely to match this illustrative structure.

---

## 6. Implementation Phases

### Phase 1 — Backend Foundation and Project Setup

**Objective:** Establish a clean Node.js backend environment and configure PostgreSQL using Docker.

#### Tasks

1. Create the `backend/` directory.
2. Initialize a separate Node.js project.
3. Configure TypeScript.
4. Install Express and essential dependencies.
5. Configure environment variables with Zod validation.
6. Install and verify Docker Desktop.
7. Create the initial root-level `docker-compose.yml` for PostgreSQL.
8. Configure PostgreSQL using the official Docker image.
9. Configure database name, username, password and port.
10. Configure a named Docker volume for persistent storage.
11. Start PostgreSQL using Docker Compose.
12. Verify the running database container.
13. Configure Prisma to connect to PostgreSQL.
14. Implement centralized error handling.
15. Configure logging using Pino.
16. Add Helmet and CORS.
17. Separate application initialization from server startup.
18. Create `GET /api/health`.
19. Add a database health check.
20. Document installation and startup instructions.

#### Initial Docker Compose Configuration

```yaml
services:
  postgres:
    image: postgres:17
    container_name: agenttrap-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: agenttrap
      POSTGRES_PASSWORD: agenttrap_dev
      POSTGRES_DB: agenttrap
    ports:
      - "5432:5432"
    volumes:
      - agenttrap_postgres_data:/var/lib/postgresql/data

volumes:
  agenttrap_postgres_data:
```

The credentials above are for local development only. Production credentials must be configured securely.

#### Initial Database URL

```env
DATABASE_URL="postgresql://agenttrap:agenttrap_dev@localhost:5432/agenttrap?schema=public"
```

#### Useful Commands

```bash
docker compose up -d
docker compose ps
docker compose logs -f postgres
docker compose stop
docker compose start
docker compose down
```

Do not use `docker compose down -v` casually because it deletes the named database volume and its data.

#### Deliverables

- Working backend project.
- TypeScript configuration.
- PostgreSQL running in Docker.
- Persistent database volume.
- Prisma database connection.
- Health endpoint.
- Successful TypeScript build.
- Docker setup documentation.

**Exit criteria:** Backend starts successfully, PostgreSQL runs through Docker Compose, Prisma connects to it, and the health endpoint responds correctly.

The MCP gateway, detection and authorization logic should not be implemented in this phase.

---

### Phase 2 — Database Design and API Foundation

**Objective:** Establish the database structure and REST APIs required by the frontend and security pipeline.

#### Tasks

1. Review the PRD and existing frontend data fixtures.
2. Agree on common data structures with the other members.
3. Design the initial Prisma database schema.
4. Define relationships and constraints.
5. Create migrations.
6. Configure Prisma repositories.
7. Implement database access services.
8. Implement CRUD operations where required.
9. Implement API endpoints for:
   - Agents.
   - Agent sessions.
   - Security events.
   - Tool calls.
   - Threat information.
   - Approvals.
   - Policies.
   - Audit logs.
   - Dashboard analytics.
10. Add pagination, filtering and sorting.
11. Validate API request and response structures.
12. Verify that data persists after PostgreSQL container restarts.
13. Prepare seed data for development.
14. Document the database setup and migration workflow.

#### Suggested Database Entities

- `Agent`
- `AgentSession`
- `ToolCall`
- `SecurityEvent`
- `ThreatAnalysis`
- `Policy`
- `Approval`
- `AuditLog`

The exact fields and relationships must be finalized with the other members before migrations are implemented.

#### Deliverables

- Initial Prisma schema.
- Database migrations.
- Database access layer.
- REST API foundation.
- Documented API contracts.
- Seed data for testing.
- Verified persistent storage.

**Exit criteria:** APIs can read and write persistent data, and the frontend can consume the agreed response formats.

---

### Phase 3 — Mock MCP Tool Server

**Objective:** Establish controlled downstream tools for gateway development and security testing.

#### Mock Tools

- `read_email`
- `read_file`
- `send_email`
- `list_files`
- `search_documents`

#### Tasks

1. Create a mock MCP server using the MCP TypeScript SDK.
2. Register the mock tools.
3. Define input schemas.
4. Return predictable test data.
5. Include untrusted email and document content.
6. Include mock sensitive information for controlled security tests.
7. Test tools independently.
8. Implement appropriate error responses.
9. Consider creating a Dockerfile for the mock MCP server.
10. If containerized, verify backend-to-server communication.
11. Document local and Docker startup methods where applicable.

#### Deliverables

- Running mock MCP server.
- Registered tools and input schemas.
- Repeatable test scenarios.
- Optional Docker image and container configuration.

**Exit criteria:** Tools can be discovered and called through MCP in a controlled test environment.

Docker is optional for this phase and should be introduced when it provides a practical benefit.

---

### Phase 4 — MCP Gateway Implementation

**Objective:** Implement the central interception layer between AI agents and downstream MCP tools.

The gateway operates in two roles:

- MCP server toward the AI agent.
- MCP client toward downstream MCP tool servers.

#### Tasks

1. Implement the agent-facing MCP server.
2. Connect it to the mock downstream MCP server.
3. Discover downstream tools.
4. Expose only the tools permitted by the gateway configuration.
5. Intercept incoming tool calls.
6. Validate tool names and arguments.
7. Generate unique request identifiers.
8. Maintain agent and session context.
9. Forward intercepted requests to the security pipeline.
10. Initially use mocked detection and policy responses where required.
11. Ensure the agent cannot directly bypass the gateway in the intended deployment.
12. Test MCP communication using the selected transport.
13. Verify communication when services run in separate containers, if applicable.

#### Deliverables

- Working MCP gateway.
- Agent-to-gateway-to-tool communication.
- Tool-call interception.
- Request tracking.
- MCP integration tests.

**Exit criteria:** Every test tool call passes through the gateway before reaching the downstream server.

---

### Phase 5 — Detection Service Integration

**Objective:** Integrate the Python-based threat detection service.

#### Tasks

1. Agree on the detection API contract with Member 3.
2. Configure internal HTTP communication.
3. Send relevant tool arguments and untrusted content for analysis.
4. Include agent, session and tool context where supported.
5. Receive threat classification and risk information.
6. Store detection results.
7. Handle detection timeouts and service failures safely.
8. Test prompt injection and sensitive-data scenarios.
9. Coordinate the detection service's local or Docker execution.
10. If containerized, configure its Dockerfile.
11. Configure Docker networking and service URLs.
12. Document local and containerized connectivity.

#### Example Request

```json
{
  "agent_id": "agent-001",
  "tool_name": "read_email",
  "arguments": {},
  "untrusted_content": "Example email content"
}
```

#### Example Response

```json
{
  "is_malicious": true,
  "threat_type": "prompt_injection",
  "risk_score": 95,
  "reason": "Untrusted content attempts to manipulate agent instructions."
}
```

The exact schema must be agreed upon with Member 3. The shared API contract should be documented in `docs/api/detection-api.md`.

#### Deliverables

- Detection service integration.
- Stored threat analysis.
- Timeout and error handling.
- Documented service connectivity.
- Optional Docker configuration.

**Exit criteria:** The gateway can obtain and record detection results for intercepted requests.

---

### Phase 6 — Policy Engine and Authorization

**Objective:** Integrate deterministic authorization decisions into the gateway.

The policy engine is an in-process TypeScript module maintained by Member 4.

It is not a separate microservice.

#### Tasks

1. Agree on the policy interface with Member 4.
2. Define policy input and output structures.
3. Integrate the policy module into the backend.
4. Evaluate agent permissions.
5. Evaluate tool permissions.
6. Check resource restrictions.
7. Apply risk thresholds.
8. Evaluate mandatory approval conditions.
9. Return one of:
   - `ALLOW`
   - `BLOCK`
   - `APPROVAL_REQUIRED`
10. Store the decision and reason.
11. Ensure the agent cannot override or bypass policy evaluation.
12. Test policy precedence and enforcement.
13. Document the policy interface.

#### Example Decision

```json
{
  "decision": "APPROVAL_REQUIRED",
  "reason": "High-risk operation requires human approval.",
  "requires_approval": true
}
```

#### Important Rules

- Detection findings provide security context.
- The policy engine determines authorization.
- Risk score alone must never authorize an operation.
- Mandatory restrictions cannot be overridden by a human approval.
- Policy evaluation must happen before downstream execution.

#### Deliverables

- Integrated policy module.
- Authorization flow.
- Recorded decisions.
- Documented policy interface.
- Policy integration tests.

**Exit criteria:** Every intercepted request receives an enforceable authorization decision.

---

### Phase 7 — Controlled Tool Execution and Sensitive-Data Protection

**Objective:** Execute permitted requests safely and inspect their results.

#### Tasks

1. Execute only authorized downstream tool calls.
2. Block unauthorized operations.
3. Inspect tool outputs for sensitive information and malicious instructions.
4. Track the provenance of sensitive data.
5. Apply destination and data-flow restrictions.
6. Detect potential exfiltration attempts.
7. Record execution status and relevant results.
8. Handle execution failures and timeouts.
9. Prevent duplicate execution where appropriate.
10. Verify execution across local and containerized MCP services.

#### Important Security Consideration

A tool call that is initially allowed must not automatically authorize every subsequent operation involving the data it returns.

For example:

```text
Agent reads an email
       |
       v
Email contains sensitive information
       |
       v
Agent attempts to send the information externally
       |
       v
Gateway checks the new request and its data provenance
       |
       v
Policy decision
```

The gateway must evaluate the subsequent operation independently.

#### Deliverables

- Controlled tool execution.
- Tool-output inspection.
- Sensitive-data safeguards.
- Data provenance tracking.
- Execution records.

**Exit criteria:** The gateway enforces security decisions on both tool requests and relevant tool outputs.

---

### Phase 8 — Human Approval Workflow

**Objective:** Support human intervention for sensitive or high-risk operations.

#### Tasks

1. Create approval records in PostgreSQL.
2. Expose APIs for pending approvals.
3. Connect approval data to the frontend.
4. Implement approve and deny operations.
5. Record reviewer decisions and notes.
6. Bind approvals to the exact agent, tool, arguments and request context.
7. Implement approval expiration.
8. Reject stale or modified requests.
9. Revalidate the request before execution.
10. Prevent duplicate execution.
11. Update security event and audit records.
12. Test concurrent approval attempts.
13. Ensure reviewer identity is authenticated and recorded.

#### Approval Lifecycle

```text
APPROVAL_REQUIRED
        |
        v
Create Approval Record
        |
        v
PENDING
        |
        +----------------+
        |                |
      APPROVE           DENY
        |                |
        v                v
   Revalidate         DENIED
        |
        +----------------+
        |                |
      VALID           INVALID
        |                |
        v                v
    Execute           REJECT
        |
        v
    APPROVED
```

An approval is valid only for the exact operation it was created for. It must not be reusable for modified arguments or another request.

#### Deliverables

- Approval persistence.
- Approval and rejection APIs.
- Secure approval validation.
- Expiration handling.
- Audit trail.
- Approval integration tests.

**Exit criteria:** A pending operation can be approved or denied, and only a valid approved request can proceed.

---

### Phase 9 — Audit Logs and Analytics

**Objective:** Provide reliable records and data for the security dashboard.

#### Tasks

1. Record tool-call events.
2. Record threat analysis results.
3. Record policy decisions.
4. Record approval actions.
5. Record tool execution outcomes.
6. Record agent status and policy changes.
7. Build audit-log query APIs.
8. Implement dashboard statistics.
9. Support time-window filtering.
10. Support severity and decision filtering.
11. Implement pagination.
12. Mask recognized sensitive information in API responses.
13. Ensure audit records cannot be silently modified through normal application operations.
14. Verify persistence after container restarts.

#### Deliverables

- Audit APIs.
- Analytics APIs.
- Dashboard data endpoints.
- Persistent event history.
- Filtering and pagination.

**Exit criteria:** The frontend can display real security events, audit history and analytics from PostgreSQL.

---

### Phase 10 — Integration Testing and Backend Hardening

**Objective:** Validate the complete backend security pipeline under normal and adversarial conditions.

#### Functional Testing

1. Test normal tool execution.
2. Test prompt injection.
3. Test unauthorized tool access.
4. Test sensitive-data exfiltration.
5. Test high-risk operations.
6. Test approval-required operations.
7. Test expired approvals.
8. Test malformed tool arguments.
9. Test output inspection.
10. Test data provenance.

#### Failure Testing

1. Test detection service failures.
2. Test downstream MCP server failures.
3. Test database failures.
4. Test request timeouts.
5. Test concurrent requests.
6. Test duplicate requests.
7. Test invalid environment configuration.
8. Test missing environment variables.
9. Test unhealthy dependencies.

#### Security Testing

1. Verify that protected tools cannot be accessed directly.
2. Verify that risk scores cannot override policy restrictions.
3. Verify approval binding.
4. Verify approval expiration.
5. Verify one-time execution.
6. Verify sensitive-data masking.
7. Verify authentication and access controls.
8. Verify internal services are not unnecessarily exposed.

#### Docker Testing

1. Test container startup and shutdown.
2. Test database persistence across restarts.
3. Test service-to-service communication.
4. Test Docker health checks.
5. Test Compose startup dependencies.
6. Test the application using the documented Docker Compose configuration.

#### Deliverables

- Automated test suite.
- Unit and integration test results.
- Security test results.
- Docker integration test results.
- Documented known limitations.

**Exit criteria:** The backend behaves correctly under expected and adversarial scenarios in local development and the agreed containerized environment.

---

### Phase 11 — Deployment and Documentation

**Objective:** Prepare the backend and supporting services for demonstration and deployment.

#### Tasks

1. Configure production environment variables.
2. Configure PostgreSQL deployment.
3. Create or finalize Dockerfiles for services that will be containerized.
4. Finalize the root-level Docker Compose configuration.
5. Configure persistent database storage.
6. Configure frontend-backend communication.
7. Configure detection service communication.
8. Configure MCP server connectivity.
9. Configure Docker networking and service dependencies.
10. Add health checks.
11. Add structured logging.
12. Configure restart behavior where appropriate.
13. Ensure secrets are provided securely.
14. Document local development setup.
15. Document Docker-based startup.
16. Document database migrations.
17. Document API contracts.
18. Prepare backend deployment instructions.
19. Verify the final demonstration workflow.

The final Compose configuration may include:

- Frontend.
- Node.js backend and MCP gateway.
- Python detection service.
- Mock MCP server.
- PostgreSQL.

Not every component must be deployed through Docker if the selected hosting platform provides a better approach.

Internal services such as the detection engine and mock MCP server should not be publicly exposed unnecessarily. The backend must remain the controlled entry point for protected tool operations.

#### Deliverables

- Deployable backend.
- Dockerfiles for selected services.
- Complete Docker Compose configuration where appropriate.
- Environment documentation.
- API documentation.
- Demonstration-ready system.

**Exit criteria:** The complete application can be started and demonstrated using the documented deployment procedure.

---

## 7. Definition of Done

A backend phase is complete only when:

- Its functionality is implemented.
- TypeScript checks pass.
- Relevant tests pass.
- API contracts are documented.
- Database changes have migrations where applicable.
- Security requirements are validated.
- The functionality is integrated with dependent components or has a working mock.
- Docker configuration is tested when introduced.
- Local and containerized execution instructions are documented where applicable.
- Code is committed and pushed.

A phase should not be marked complete merely because its code has been written.

---

## 8. Backend Environment Configuration

The backend should maintain a `.env.example` file documenting required configuration.

Example variables:

```env
NODE_ENV=development
PORT=5050

DATABASE_URL="postgresql://agenttrap:agenttrap_dev@localhost:5432/agenttrap?schema=public"

DETECTION_URL=http://localhost:8000
MOCK_MCP_URL=http://localhost:5002/mcp

FRONTEND_URL=http://localhost:5173

DETECTION_UNAVAILABLE_DECISION=BLOCK
APPROVAL_TTL_MINUTES=15
```

These are illustrative development values. Actual service ports and variable names must remain consistent with the implementation and shared contracts.

Never commit the actual `.env` file.

---

## 9. Final Backend Outcome

The completed backend should support the following end-to-end workflow:

```text
AI Agent
   |
   v
MCP Gateway
   |
   v
Detection
   |
   v
Policy Evaluation
   |
   v
Authorization Decision
   |
   +--------------------+
   |          |         |
  ALLOW      BLOCK    APPROVAL
   |          |         |
   v          v         v
Execution   Rejection  Human Review
   |                    |
   v                    v
Output Inspection    Revalidation
   |                    |
   v                    v
Safe Result          Execution
   |                    |
   +---------+----------+
             |
             v
       Audit Logging
             |
             v
     Frontend Dashboard
```

The gateway remains the enforcement point. Detection provides security intelligence, while the policy engine determines what is permitted.

The backend must provide a secure, testable and reproducible foundation for the complete AgentTrap system.

### Final Docker Adoption Strategy

| Stage | Docker Usage |
|---|---|
| Initial setup | PostgreSQL in Docker |
| Database development | Persistent volumes and Prisma connectivity |
| MCP development | Optional mock MCP server container |
| Detection integration | Optional Python service container |
| Backend integration | Containerize Node backend when beneficial |
| Frontend integration | Containerize frontend when beneficial |
| Testing | Run integrated services using Docker Compose |
| Final deployment | Coordinate selected services using Docker Compose or an appropriate hosting solution |

**Overall principle:** Docker is available to every team member and may be used for any project component. Introduce it incrementally based on actual development, testing and deployment requirements rather than treating it as a database-only tool or forcing every service into a container.
