# AgentTrap Backend (Phase 1 & Phase 2)

Modular Node.js + TypeScript backend for **AgentTrap**, a runtime security gateway for autonomous AI agents.

All backend code lives inside `backend/`. It depends on the built [`policy/`](../policy) package, so build that first (`npm run setup` at the root does it).

---

## Architecture

The backend follows a layered architecture that keeps HTTP concerns separate from business logic and database access:

```text
HTTP Request
   │
   ▼
Middleware (Helmet, CORS, JSON parser, Pino HTTP logger)
   │
   ▼
Routes (src/routes/)             → Declare API endpoints & attach Zod validators
   │
   ▼
Controllers (src/controllers/)   → Parse HTTP input & format JSON responses
   │
   ▼
Services (src/services/)         → Business logic & threshold evaluation
   │
   ▼
Repositories (src/repositories/) → Prisma data-access queries & transactions
   │
   ▼
Config / Prisma (src/config/, prisma/) → Environment, logging, PostgreSQL access
   │
   ▼
Middleware (not-found, error)    → Centralized 404, Zod, Prisma & error handling
```

`src/app.ts` initializes the Express application without starting a network listener so it can be imported directly in tests. `src/server.ts` handles binding the port and graceful shutdown (including closing the Prisma connection).

---

## Folder Responsibilities

| Path | Responsibility |
| --- | --- |
| `../docker-compose.yml` | Root Docker Compose definition for PostgreSQL 17 with persistent volume |
| `prisma/schema.prisma` | PostgreSQL schema (`Agent`, `AgentSession`, `ToolCall`, `ThreatAnalysis`, `Policy`, `SecurityEvent`, `Approval`, `AuditLog`) |
| `prisma/seed.ts` | Idempotent seed script mirroring the frontend `src/demo.ts` fixtures (6 agents and the default policy; add `-- --samples` for 240 made-up events) |
| `src/config/` | Environment validation (`env.ts`), Prisma singleton & DB check (`database.ts`), Pino logger (`logger.ts`) |
| `src/validators/` | Zod schemas for params, query filters, pagination, and request bodies |
| `src/repositories/` | Prisma queries and transactions per domain |
| `src/services/` | Business logic, severity/threshold evaluation, dashboard analytics aggregation |
| `src/controllers/` | HTTP request/response handlers |
| `src/routes/` | Express routers mounted under `/api` |
| `src/middleware/` | Zod validation (`validation.middleware.ts`), 404 handler, centralized error handler |
| `src/types/` | Shared TypeScript API and pagination types |
| `src/utils/` | `sendSuccess`, `sendPaginated`, `sendError`, and pagination helpers |
| `tests/` | Automated backend tests (`node:test` via `tsx`) |

---

## Prerequisites

- **Node.js** 24 LTS (and npm)
- **Docker Desktop** (for running PostgreSQL 17 via `docker compose`) or a local PostgreSQL 14+ instance

---

## Installation & Environment Setup

```bash
cd backend
npm install
cp .env.example .env
```

`backend/.env.example` defaults match the root `docker-compose.yml` PostgreSQL service:

```env
NODE_ENV=development
PORT=5050
DATABASE_URL=postgresql://agenttrap:agenttrap_dev@localhost:5432/agenttrap?schema=public
FRONTEND_URL=http://localhost:5173
LOG_LEVEL=info
DETECTION_SERVICE_URL=http://localhost:8000
```

Never commit a real `.env` file or hardcode credentials.

---

## PostgreSQL (Docker) & Prisma Workflow

Start PostgreSQL from the repository root:

```bash
docker compose up -d
docker compose ps
```

Generate the Prisma Client, apply migrations, and seed the demo agents from `backend/`:

```bash
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
```

Other useful commands:

```bash
npm run db:studio   # Open Prisma Studio
docker compose stop # Stop PostgreSQL without deleting data
```

> Do not run `docker compose down -v` casually, as `-v` deletes the `agenttrap_postgres_data` volume.

---

## Running & Testing the Backend

```bash
npm run dev        # Development server with auto-restart (http://localhost:5050)
npm run typecheck  # TypeScript validation
npm run build      # Compile to dist/
npm start          # Run compiled production server
npm test           # Run automated tests
```

Expected local backend URL: **`http://localhost:5050`**

---

## Phase 2 REST API Endpoints

All endpoints return `{ success, message, data?, meta?, error? }`. Paginated endpoints support `page`, `limit` (max 100), and `sortOrder` (`asc` | `desc`).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/health/db` | PostgreSQL connectivity check (`200` or `503`) |
| `GET` | `/api/agents` | List agents (paginated, filter by `status`, `search`) |
| `GET` | `/api/agents/:id` | Get agent details, recent sessions, and recent events |
| `POST` | `/api/agents` | Create an agent |
| `PATCH` | `/api/agents/:id` | Update an agent |
| `DELETE` | `/api/agents/:id` | Delete an agent |
| `GET` | `/api/agents/:id/sessions` | List recent sessions for an agent |
| `POST` | `/api/agents/:id/sessions` | Open a new agent session |
| `POST` | `/api/agents/:id/sessions/:sessionId/close` | Close an active agent session |
| `GET` | `/api/events` | List security events (filter by `agentId`, `severity`, `decision`, `toolName`, `minRisk`, `hours`, `search`) |
| `GET` | `/api/events/threats` | List threat events (`minRisk` defaults to `50`) |
| `GET` | `/api/threats` | Alias for `/api/events/threats` |
| `GET` | `/api/events/:id` | Get full event details (tool call, threat analysis, approval, audit logs) |
| `POST` | `/api/events` | Record a security event with tool call, threat analysis, policy evaluation, and audit log |
| `GET` | `/api/tool-calls` | List intercepted tool calls (filter by `agentId`, `toolName`, `status`) |
| `GET` | `/api/approvals` | List approval requests (filter by `status`, `agentId`) |
| `GET` | `/api/approvals/:id` | Get approval request details |
| `POST` | `/api/approvals/:id/decision` | Submit `APPROVED` or `DENIED` with `reviewerNote` and `reviewedBy` (transactional with audit log) |
| `GET` | `/api/policies` | List policies (filter by `isActive`) |
| `GET` | `/api/policies/:id` | Get policy details |
| `POST` | `/api/policies` | Create a policy (`reviewThreshold < blockThreshold`) |
| `PATCH` | `/api/policies/:id` | Update a policy |
| `DELETE` | `/api/policies/:id` | Delete a policy |
| `GET` | `/api/audit-logs` | List audit logs (filter by `agentId`, `eventId`, `decision`, `action`, `search`) |
| `GET` | `/api/analytics/dashboard` | Dashboard KPIs, 24-bucket `severityTimeline`, and `recentActivity` (`?hours=24`) |
| `GET` | `/api/gateway/tools` | Discover downstream MCP tools from `mock-mcp-server` (HTTP via `MOCK_MCP_URL` or local stdio) |
| `GET` | `/api/health/integrations` | Status of the database, detector and tool server |
| `GET` | `/api/simulator/scenarios` | List attack and normal scenarios |
| `POST` | `/api/simulator/run` | Run one scenario through the real gateway (`scenarioId`) |
| `POST` | `/api/simulator/run-all` | Run every scenario and return measured results |
| `POST` | `/api/gateway/intercept` | Intercept a tool call, call `evaluatePolicy()` before execution, block `BLOCK`, hold `APPROVAL_REQUIRED` with request-bound single-use approval, or allow `ALLOW` (invoking downstream MCP tool when available) |
| `POST` | `/api/gateway/approvals/:id/execute` | Revalidate an approved request (expiry, single-use, SHA-256 request binding, and policy re-check) before execution |

---

## How the Gateway Decides

- **Policy:** [policy-engine.service.ts](src/services/policy-engine.service.ts) maps gateway records onto the shared `policy/` package. Empty permission lists deny.
- **Tools and resources:** [tool-registry.ts](src/services/tool-registry.ts) derives the protected resource from the arguments that will run. Callers cannot send a resource or a risk score.
- **Detection:** [detection.service.ts](src/services/detection.service.ts) calls `POST /analyze` on `DETECTION_SERVICE_URL` for the request. If it fails, or the payload is too large to analyze fully, `DETECTION_UNAVAILABLE_DECISION` applies (default `BLOCK`). A match from the language model alone asks for review; it blocks only when a rule agrees.
- **Output inspection:** [output-inspection.service.ts](src/services/output-inspection.service.ts) checks results with the detector and local patterns. An unsafe or suspicious result is withheld and the event becomes `BLOCKED`.
- **Data origin:** [provenance.service.ts](src/services/provenance.service.ts) remembers, per session, that secrets or hostile content were found. That session can then send only to `ALLOWED_EGRESS_DOMAINS`. This survives a restart. It ends when an operator starts a new session for the agent.
- **Approvals:** bound to a SHA-256 of the request, valid for `APPROVAL_TTL_MINUTES`, rechecked before running, and claimed before execution so each runs at most once. Send `{}` to `/execute` to run the stored request.
- **Tool timeouts:** `MCP_TOOL_TIMEOUT_MS` (default `5000`) ends a slow tool call and records it as `FAILED`.

---

## Connecting an Agent over MCP

- **HTTP:** `POST http://localhost:5050/mcp`. An agent sees only the tools it is allowed to use.
- **Stdio:** `AGENT_ID=code-agent npm run mcp:gateway`

A held call returns `APPROVAL_REQUIRED`. Once a person approves it, the agent repeats the call with identical arguments and it runs once.

## Keys

| Key | Opens |
| --- | --- |
| Clerk session (`CLERK_SECRET_KEY`) | `/api`, according to the person's role. See [Sign-in](../README.md#sign-in) |
| `API_KEY` | The whole `/api`. Used only when Clerk is not configured |
| `AGENT_KEYS` (`slug=key,slug=key`) | `/mcp` and `POST /api/gateway/intercept`, as that agent only |

Production requires Clerk or `API_KEY`. With none of these set, sign-in is off and `/mcp` trusts the `x-agent-id` header, so use that only for local work. `/api/health` and `/api/health/db` are always public.

**Integration tests:** `npm run test:integration` needs PostgreSQL. It uses its own `agenttrap_test` schema. Set `TEST_MOCK_MCP_URL` to test against the tool server over HTTP.
