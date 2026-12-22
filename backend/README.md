# AgentTrap Backend (Phase 1)

Modular Node.js + TypeScript backend foundation for **AgentTrap**, a runtime security gateway for autonomous AI agents.

The existing React/Vite frontend at the repository root remains untouched. All backend code lives inside `backend/`.

---

## Architecture

The backend follows a layered architecture that keeps HTTP concerns separate from business logic and infrastructure configuration:

```text
HTTP Request
   │
   ▼
Middleware (Helmet, CORS, JSON parser, Pino HTTP logger)
   │
   ▼
Routes (src/routes/)         → Declare API endpoints
   │
   ▼
Controllers (src/controllers/) → Parse HTTP input & format responses
   │
   ▼
Services (src/services/)     → Application / business logic
   │
   ▼
Config / Prisma (src/config/, prisma/) → Environment, logging, PostgreSQL access
   │
   ▼
Middleware (not-found, error) → Centralized 404 and error handling
```

`src/app.ts` initializes the Express application without starting a network listener so it can be imported directly in tests. `src/server.ts` handles binding the port and graceful shutdown (including closing the Prisma connection).

---

## Folder Responsibilities

| Path | Responsibility |
| --- | --- |
| `prisma/schema.prisma` | PostgreSQL datasource and Prisma Client generator (extensible for future models) |
| `src/config/env.ts` | Loads `.env` and validates environment variables with Zod |
| `src/config/database.ts` | Prisma Client singleton, connectivity check, and clean disconnect |
| `src/config/logger.ts` | Structured Pino logger with sensitive-field redaction |
| `src/routes/index.ts` | Root `/api` router mounting feature routers |
| `src/routes/health.routes.ts` | Health check endpoints (`/api/health`, `/api/health/db`) |
| `src/controllers/health.controller.ts` | HTTP handlers for service and database health checks |
| `src/services/health.service.ts` | Service and database health evaluation logic |
| `src/middleware/not-found.middleware.ts` | Structured 404 responses |
| `src/middleware/error.middleware.ts` | Centralized error handling (`ZodError`, `AppError`, malformed JSON, unexpected errors) |
| `src/types/common.types.ts` | Shared TypeScript response and health payload types |
| `src/utils/api-response.ts` | Standard `sendSuccess` and `sendError` JSON helpers |
| `src/app.ts` | Express app factory and middleware/route wiring |
| `src/server.ts` | HTTP server startup and graceful shutdown |
| `tests/` | Automated backend tests (`node:test` via `tsx`) |

### Planned Future Modules (Not Yet Implemented)

- `src/services/gateway.service.ts` — tool-call orchestration
- `src/mcp/` — MCP client and server implementations
- `src/services/detection.service.ts` — Python detection API integration
- `src/services/policy.service.ts` — policy evaluation integration
- `src/services/audit.service.ts` — security event persistence
- `src/services/approval.service.ts` — human approval workflows

---

## Prerequisites

- **Node.js** 24+ (and npm)
- **PostgreSQL** 14+ (optional for running `/api/health`, required for `/api/health/db` to report `connected` and for migrations)

---

## Installation

```bash
cd backend
npm install
```

> On Windows PowerShell, if script execution is restricted, use `npm.cmd` instead of `npm`.

---

## Environment Configuration

Copy the example file and fill in your local values:

```bash
cp .env.example .env
```

Variables:

| Variable | Description | Default |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `PORT` | HTTP port for the backend server | `5000` |
| `DATABASE_URL` | PostgreSQL connection string (`postgresql://USER:PASSWORD@localhost:5432/agenttrap`) | Optional at startup (required for DB checks & migrations) |
| `FRONTEND_URL` | Allowed CORS origin for the React frontend | `http://localhost:5173` |
| `LOG_LEVEL` | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`) | `info` |

Never commit a real `.env` file or hardcode credentials.

---

## PostgreSQL & Prisma Commands

Generate the Prisma client:

```bash
npm run db:generate
```

Run development migrations (once models are added and PostgreSQL is running):

```bash
npm run db:migrate
```

Open Prisma Studio:

```bash
npm run db:studio
```

---

## Running the Backend

Development server (auto-restart via `tsx watch`):

```bash
npm run dev
```

Type-check and build for production:

```bash
npm run typecheck
npm run build
```

Run the compiled production server:

```bash
npm start
```

Run backend tests:

```bash
npm test
```

Expected local backend URL: **`http://localhost:5000`**

---

## Testing the Health Endpoints

### Service health

```bash
curl http://localhost:5000/api/health
```

Example response (`200 OK`):

```json
{
  "success": true,
  "message": "AgentTrap backend is running",
  "data": {
    "service": "agenttrap-backend",
    "status": "healthy",
    "environment": "development",
    "uptimeSeconds": 12,
    "timestamp": "2026-12-22T12:00:00.000Z"
  }
}
```

### Database health

```bash
curl http://localhost:5000/api/health/db
```

Returns `200 OK` with `"database": "connected"` when PostgreSQL is reachable, or `503 Service Unavailable` with `"database": "not_configured"` / `"unreachable"` when it is not. Credentials and internal database errors are never exposed in responses.

