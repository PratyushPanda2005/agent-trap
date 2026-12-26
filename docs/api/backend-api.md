# Backend API

## 1. Purpose

This document defines the REST API used by the AgentTrap frontend to communicate with the Node.js backend.

The API supports dashboard monitoring, agent management, tool-call activity, threat monitoring, approvals, policies and audit logs.

The MCP gateway handles agent tool communication separately. It is not part of this REST API.

## 2. Base URL

```text
/api/v1
```

Local development:

```text
http://localhost:5000/api/v1
```

The port may change through environment configuration.

## 3. API Endpoints

### Health

| Method | Endpoint  | Purpose                           |
| ------ | --------- | --------------------------------- |
| GET    | `/health` | Check backend and database health |

### Dashboard

| Method | Endpoint              | Purpose                        |
| ------ | --------------------- | ------------------------------ |
| GET    | `/dashboard/overview` | Fetch dashboard statistics     |
| GET    | `/dashboard/activity` | Fetch recent security activity |

### Agents

| Method | Endpoint      | Purpose                        |
| ------ | ------------- | ------------------------------ |
| GET    | `/agents`     | List registered agents         |
| GET    | `/agents/:id` | Get agent details and activity |

### Tool Calls

| Method | Endpoint          | Purpose                     |
| ------ | ----------------- | --------------------------- |
| GET    | `/tool-calls`     | List intercepted tool calls |
| GET    | `/tool-calls/:id` | Get tool-call details       |

### Threats

| Method | Endpoint       | Purpose               |
| ------ | -------------- | --------------------- |
| GET    | `/threats`     | List detected threats |
| GET    | `/threats/:id` | Get threat details    |

### Approvals

| Method | Endpoint                 | Purpose                             |
| ------ | ------------------------ | ----------------------------------- |
| GET    | `/approvals`             | List pending and reviewed approvals |
| POST   | `/approvals/:id/approve` | Approve a pending tool call         |
| POST   | `/approvals/:id/deny`    | Deny a pending tool call            |

Approval decisions must be validated by the backend. The frontend must never execute a tool call directly.

### Policies

| Method | Endpoint        | Purpose                   |
| ------ | --------------- | ------------------------- |
| GET    | `/policies`     | List configured policies  |
| GET    | `/policies/:id` | Get policy details        |
| PATCH  | `/policies/:id` | Update an existing policy |

Policy updates must be validated and recorded in the audit log.

### Audit Logs

| Method | Endpoint          | Purpose                                   |
| ------ | ----------------- | ----------------------------------------- |
| GET    | `/audit-logs`     | Fetch security and administrative records |
| GET    | `/audit-logs/:id` | Get audit record details                  |

## 4. Response Format

Successful responses should follow a consistent structure:

```json
{
  "success": true,
  "data": {}
}
```

Error responses:

```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Requested resource was not found"
  }
}
```

## 5. API Requirements

- Validate request parameters, query strings and request bodies.
- Use consistent HTTP status codes.
- Support pagination and filtering for event, threat and audit listings.
- Keep security decisions and tool execution inside the backend.
- Record approval decisions and policy changes in the audit log.
- Do not expose internal service credentials or sensitive tool data through API responses.
- Protect management endpoints with authentication and appropriate authorization before production use.

## 6. Implementation Note

This document defines the proposed API contract. Request fields, response schemas and endpoint details should be finalized alongside their implementation.

Related documentation:

- [System Overview](../architecture/system-overview.md)
- [Request Lifecycle](../architecture/request-lifecycle.md)
- [Policy Contract](./policy-contract.md)
- [Detection API](./detection-api.md)
