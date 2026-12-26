# AgentTrap Backend (Phase 1 & Phase 2)

Modular Node.js + TypeScript backend for **AgentTrap**, a runtime security gateway for autonomous AI agents.

The existing React/Vite frontend at the repository root remains untouched. All backend code lives inside `backend/`.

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
| `prisma/seed.ts` | Idempotent seed script mirroring the frontend `src/demo.ts` fixtures (6 agents, default policy, 240 events) |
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
PORT=5000
DATABASE_URL=postgresql://agenttrap:agenttrap_dev@localhost:5432/agenttrap?schema=public
FRONTEND_URL=http://localhost:5173
LOG_LEVEL=info
```

Never commit a real `.env` file or hardcode credentials.

---

## PostgreSQL (Docker) & Prisma Workflow

Start PostgreSQL from the repository root:

```bash
docker compose up -d
docker compose ps
```

Generate the Prisma Client, apply migrations, and seed sample data from `backend/`:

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
npm run dev        # Development server with auto-restart (http://localhost:5000)
npm run typecheck  # TypeScript validation
npm run build      # Compile to dist/
npm start          # Run compiled production server
npm test           # Run automated tests
```

Expected local backend URL: **`http://localhost:5000`**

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
| `POST` | `/api/gateway/intercept` | Intercept a tool call, call `evaluatePolicy()` before execution, block `BLOCK`, hold `APPROVAL_REQUIRED` with request-bound single-use approval, or allow `ALLOW` (invoking downstream MCP tool when available) |
| `POST` | `/api/gateway/approvals/:id/execute` | Revalidate an approved request (expiry, single-use, SHA-256 request binding, and policy re-check) before execution |

---

## Policy Engine & Detection Fallback

- **Wiring `policy/`:** [policy-engine.service.ts](src/services/policy-engine.service.ts) exposes `evaluatePolicy()` and `registerPolicyEvaluator()` so Member 4's `policy/` package can be wired in directly without changing gateway or controller code.
- **Detection Unavailable Behavior:** Controlled by `DETECTION_UNAVAILABLE_DECISION` in `.env` (defaults to **`BLOCK`** — fail-closed). Set to `APPROVAL_REQUIRED` if you want unavailable detection to route to human review instead.
- **Approval Binding & Single-Use:** Approvals store a canonical SHA-256 `requestHash`, `expiresAt` (`APPROVAL_TTL_MINUTES`, default `15`), `usedAt`, and `executionCount` so approved requests cannot be modified, expired, or replayed.

---

## Phase 4 — Agent-Facing MCP Gateway

AgentTrap exposes an agent-facing MCP server that intercepts `tools/call` requests before forwarding permitted calls to `mock-mcp-server`:

- **Streamable HTTP MCP Endpoint:** `POST http://localhost:5000/mcp` (accepts optional `x-agent-id` and `x-session-id` headers; defaults to `DEFAULT_AGENT_SLUG=research-agent`).
- **Stdio MCP Gateway:**
  ```bash
  cd backend
  npm run mcp:gateway
  ```
- **Detection Mode (`DETECTION_MODE`):** `mock` (default for Phase 4), `live` (calls `${DETECTION_SERVICE_URL}/analyze` in Phase 5), or `unavailable` (tests fail-closed `BLOCK`).

---

## Phase 7 — Tool Execution, Output Inspection & Provenance

- **Output Inspection** (`src/services/output-inspection.service.ts`): Inspects downstream tool outputs (`post_execution` stage) for simulated/real secrets, PII, and indirect prompt injection, redacting/blocking unsafe responses and logging `OUTPUT_INSPECTION_FLAGGED`.
- **Data Provenance & Exfiltration Prevention** (`src/services/provenance.service.ts`): Tracks per-session/per-agent taint when sensitive data or untrusted content is accessed, blocking subsequent external egress (domains outside `ALLOWED_EGRESS_DOMAINS`) via tools such as `send_email`.
- **Execution Timeouts & Failure Recording** (`src/services/mcp-client.service.ts`): Enforces `MCP_TOOL_TIMEOUT_MS` (default `5000ms`) and persists `ToolCall.status = FAILED` on downstream timeout/error.
