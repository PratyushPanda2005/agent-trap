# AgentTrap

A security gateway between AI agents and their tools. Every tool call is checked for threats, evaluated against policy, and allowed, blocked or held for a person. Results are checked again before the agent sees them.

| Folder | What it is |
| --- | --- |
| `src/` | Dashboard (React, Vite, TypeScript) |
| `backend/` | Gateway, API and agent-facing MCP server (Express, Prisma, PostgreSQL) |
| `policy/` | Deterministic policy engine, built into the backend |
| `detection-service/` | Threat detector: rules plus a local language model (Python, FastAPI) |
| `mock-mcp-server/` | Simulated tools; nothing real is sent, read or paid |

Product requirements and current status are in [PRD.md](docs\product\PRD.md).

## Run everything in Docker

Needs Docker and Node 24+.

```bash
npm run stack
```

The first run takes a few minutes because it downloads the detection model. It also creates `.env` with random keys. See [Sign-in](#sign-in) to use Clerk. Then:

- **Dashboard:** http://localhost:8080. Sign in with Clerk, or with the `API_KEY` value from `.env` if Clerk is not set up.
- **Agents:** connect an MCP client to `http://localhost:5050/mcp` with the header `Authorization: Bearer <agent key>`. The keys are in `AGENT_KEYS` in `.env`, one per agent.

Stop it with `npm run stack:down`. Data is kept.

To see the approval flow, open `/simulator`, run **Payment needing approval**, approve it, then run the approved call. Over MCP, the agent repeats the same call after approval.

## Sign-in

Add these to `.env` in the project root, then run `npm run stack` again:

```bash
VITE_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
ADMIN_EMAILS=you@example.com
```

Signing up gives no access by itself. Each person needs a role:

| Role | Can do | How to give it |
| --- | --- | --- |
| Administrator | Everything | List their verified email in `ADMIN_EMAILS`, or set `{"role": "admin"}` |
| Reviewer | View everything; approve, deny and run held calls | Set `{"role": "reviewer"}` |

Set roles in the Clerk dashboard under the user's **public metadata**. Changes apply within 30 seconds. Approvals and policy edits are recorded under the person's email.

For local development, put `CLERK_SECRET_KEY` and `ADMIN_EMAILS` in `backend/.env` as well. Agents never use Clerk; they keep their own keys.

## Develop without rebuilding containers

```bash
npm run setup
npm run services                      # PostgreSQL and the detector, in Docker
cp backend/.env.example backend/.env
cd backend && npx prisma migrate deploy && npm run db:seed && npm run dev
```

In a second terminal, from the root, run `npm run dev:live` and open http://localhost:5173. Without Clerk keys, local mode has no sign-in. It listens on this machine only. Stop the Docker backend first (`docker compose stop backend`), since both use port 5050.

## Demo mode

`npm run dev` and the Vercel build use local fixtures from `src/demo.ts` with no backend. For a live build, set `VITE_API_URL` to the API address, ending in `/api`.

## Tests

```bash
npm test
npm test --prefix policy
npm test --prefix mock-mcp-server
npm test --prefix backend
npm run test:integration --prefix backend   # needs PostgreSQL
```

## Detection strictness

`DETECTION_CONTEXTUAL_FPR` sets how easily the language model raises suspicion. Compose uses `0.001`, which gives few false alarms. `0.01` catches subtler attacks but withheld 6 of the 13 harmless mock results we tried, against 1 of 13 at `0.001`.

## Before exposing this to a network

Ports are published on this machine only. Before changing that, add HTTPS, set your own `POSTGRES_PASSWORD`, and switch Clerk from development keys to a production instance.
