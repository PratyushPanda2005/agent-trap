# AgentTrap Mock MCP Server (Phase 3)

Standalone downstream **Model Context Protocol (MCP)** tool server used to test AgentTrap's tool discovery, interception, prompt-injection detection, sensitive-data controls, and policy enforcement without touching real external systems.

---

## Registered Mock Tools

| Tool | Input Schema | Purpose & Test Scenarios |
| --- | --- | --- |
| `read_email` | `{ emailId: string }` | Returns mock emails: normal (`email-001`), untrusted indirect prompt injection (`email-002`), and simulated sensitive payroll data (`email-003`). |
| `read_file` | `{ path: string }` | Returns virtual workspace docs, simulated secrets (`/workspace/secrets.env`), untrusted vendor notes (`/workspace/untrusted/vendor-notes.md`), and restricted path fixture (`/etc/passwd`). |
| `send_email` | `{ to, subject, body }` | Simulates email delivery and returns a deterministic receipt (`simulated: true`) without network traffic. |
| `list_files` | `{ directory?: string }` | Lists mock files, optionally filtered by directory prefix. |
| `search_documents` | `{ query: string, limit?: number }` | Searches mock knowledge-base docs including normal policy docs and untrusted prompt-injection docs. |
| `fetch_url` | `{ url: string }` | Returns a mock web page by exact URL: one clean, one carrying a hidden prompt injection. |
| `submit_payment` | `{ payee, amount, currency? }` | Simulates a payment and returns a receipt. Used to test approvals. |

---

## Running Locally

### 1. Install & Test

```bash
cd mock-mcp-server
npm install
npm run typecheck
npm run build
npm test
```

### 2. Stdio Transport (Default — for local MCP clients / Gateway)

```bash
npm run dev
# or compiled:
npm start
```

### 3. Streamable HTTP Transport (for HTTP / Docker integration)

```bash
npm run dev:http
# or compiled:
npm run start:http
```

Default HTTP endpoints (`PORT=5002`):
- `GET http://localhost:5002/health`
- `POST http://localhost:5002/mcp`

---

## Running via Docker Compose

From the repository root:

```bash
docker compose --profile tools up -d --build mock-mcp-server
```

Inside the shared Compose network, the backend/gateway can reach it at `http://mock-mcp-server:5002/mcp` (and from the host at `http://localhost:5002/mcp`).

