# Deployment Architecture

## 1. Overview

AgentTrap uses Docker Compose to run its backend, detection engine, mock MCP server, and PostgreSQL database.

The frontend can run locally during development and be added to Docker Compose when needed.

## 2. Services

| Service         | Technology              | Responsibility                        |
| --------------- | ----------------------- | ------------------------------------- |
| Frontend        | React, TypeScript, Vite | Security dashboard                    |
| Backend         | Node.js, Express        | REST APIs, MCP gateway, orchestration |
| Detection       | Python, FastAPI         | Threat analysis                       |
| Database        | PostgreSQL 17           | Persistent application and audit data |
| Mock MCP Server | MCP SDK                 | Simulated downstream tools            |

The policy engine runs inside the backend and does not require a separate container.

## 3. Deployment Structure

```mermaid
flowchart TD
    A[Browser] --> F[Frontend]
    F --> B[Backend]
    B --> D[Detection Service]
    B --> P[Policy Engine]
    B --> M[Mock MCP Server]
    B --> DB[(PostgreSQL)]
```

The backend is the central point for security checks and controlled tool execution.

## 4. Docker Configuration

- Use a root-level `docker-compose.yml`.
- Use separate Dockerfiles for containerized services.
- Store PostgreSQL data in a named volume.
- Use environment variables for service configuration.
- Use Docker service names for communication between containers.
- Add health checks and service dependencies where required.

## 5. Environment Configuration

Keep credentials and environment-specific values outside source code.

Example variables:

```env
DATABASE_URL=
DETECTION_SERVICE_URL=
MCP_SERVER_URL=
PORT=
```

Maintain `.env.example` with the required variable names, without real credentials.

## 6. Networking

- Expose the frontend and backend endpoints required by users.
- Keep the detection service, database, and downstream MCP servers internal.
- Route protected tool calls through the backend gateway.
- Do not expose downstream MCP tools directly to agents.

## 7. Development and Deployment

During development, services may run independently or through Docker Compose.

The deployment setup should support:

- Starting and stopping services together.
- Persistent database storage.
- Internal service communication.
- Configuration through environment variables.
- Rebuilding individual services when their code changes.

Production deployment must use secure credentials, restricted network access, and appropriate persistent storage.

## Related Documentation

- [System Overview](./system-overview.md)
- [Request Lifecycle](./request-lifecycle.md)
- [Database Design](./database-design.md)
- [Backend Engineering Plan](../planning/backend-engineering-plan.md)
