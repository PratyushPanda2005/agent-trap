# AgentTrap — System Architecture Overview

## 1. Purpose

AgentTrap is a runtime security gateway for AI agents that use external tools through the Model Context Protocol (MCP).

Its primary purpose is to inspect and control agent tool interactions before they reach downstream systems. It is designed to protect against:

- Indirect prompt injection embedded in webpages, emails, documents, and tool outputs.
- Unauthorized tool usage and resource access.
- Sensitive information exposure and data exfiltration.
- High-risk operations performed without appropriate authorization.
- Malicious instructions introduced through untrusted external content.

AgentTrap sits between an AI agent and the tools it is permitted to use. Rather than trusting an agent to correctly interpret every instruction or enforce its own permissions, AgentTrap applies centralized detection and deterministic policy enforcement at the tool boundary.

The system follows a central principle:

> Detection identifies potential threats; the policy engine decides what actions are permitted; the backend enforces the decision.

## 2. Architectural Goals

The architecture is designed around the following goals:

1. **Centralized enforcement:** Protected tool calls pass through AgentTrap rather than connecting directly to downstream tools.
2. **Separation of responsibilities:** Detection, authorization, execution, persistence, and presentation have distinct responsibilities.
3. **Defense in depth:** Both incoming tool requests and outgoing tool results are subject to security checks.
4. **Deterministic authorization:** Security decisions are made by an explicit policy engine rather than relying exclusively on probabilistic detection scores.
5. **Auditable execution:** Tool requests, security findings, policy decisions, approvals, and execution outcomes can be recorded.
6. **Controlled high-risk operations:** Sensitive actions can require explicit human approval.
7. **Modular development:** Frontend, backend, detection, policy, and mock tool components can be developed and tested independently.
8. **Incremental integration:** The existing frontend demo can be connected to backend capabilities progressively without requiring a complete rewrite.

## 3. High-Level Architecture

AgentTrap consists of six primary architectural components:

1. Frontend dashboard
2. Node.js backend
3. MCP gateway
4. Python detection engine
5. TypeScript policy engine
6. Downstream MCP tool servers

PostgreSQL provides persistent storage for operational and security-related data.


### 3.1 Architecture Diagram

```mermaid
flowchart TB
    Agent["AI Agent"]

    subgraph AT["AgentTrap"]
        MCP["MCP Gateway<br/>Agent-facing MCP Server"]
        Backend["Node.js Backend<br/>Express + TypeScript"]
        Detection["Detection Engine<br/>Python + FastAPI"]
        Policy["Policy Engine<br/>TypeScript Module"]
        DB[("PostgreSQL<br/>Prisma ORM")]
        Frontend["Frontend Dashboard<br/>React + TypeScript"]
    end

    subgraph Tools["Downstream Tool Environment"]
        Mock["Mock MCP Server"]
        Tool1["Email Tools"]
        Tool2["File Tools"]
        Tool3["Other Protected Tools"]
        Mock --> Tool1
        Mock --> Tool2
        Mock --> Tool3
    end

    Agent <-->|MCP| MCP
    MCP <--> Backend
    Backend <-->|Internal HTTP| Detection
    Backend --> Policy
    Backend <-->|MCP Client| Mock
    Backend <--> DB
    Frontend <-->|REST API| Backend
```

## 4. Component Responsibilities

### 4.1 Frontend Dashboard

**Technology:** React, TypeScript, Vite

The frontend provides the interface through which users monitor and manage AgentTrap.

Its responsibilities include:

- Displaying gateway activity and security events.
- Showing detected threats and their severity.
- Displaying registered agents and their activity.
- Presenting pending approval requests.
- Providing policy-management interfaces.
- Displaying audit logs and analytics.
- Running predefined attack simulation scenarios.
- Showing system and service status.

The frontend communicates with the Node.js backend through REST APIs.

The frontend is a presentation and management layer. It must not independently authorize tool calls or implement security enforcement logic.

### 4.2 Node.js Backend

**Technology:** Node.js 24 LTS, TypeScript, Express

The backend is the central orchestration and enforcement layer of AgentTrap.

It coordinates communication between the MCP gateway, detection engine, policy engine, downstream tools, database, and frontend.

Its responsibilities include:

- Exposing REST APIs to the frontend.
- Managing the agent-facing MCP gateway.
- Coordinating downstream MCP tool execution.
- Sending relevant request context to the detection engine.
- Invoking the policy engine.
- Enforcing `ALLOW`, `BLOCK`, and `APPROVAL_REQUIRED` decisions.
- Inspecting tool outputs before returning them to agents.
- Managing approval workflows.
- Persisting security events and execution records.
- Providing audit and analytics data.
- Handling errors, timeouts, and integration failures.

The backend is responsible for enforcing security decisions. A decision returned by another component must not be treated as effective until the backend has applied it to the requested operation.

### 4.3 MCP Gateway

**Technology:** MCP TypeScript SDK, integrated with the Node.js backend

The MCP gateway provides the controlled connection between AI agents and downstream tool servers.

It operates in two directions:

- **MCP server toward the agent:** Exposes the tools that the agent is permitted to discover and request.
- **MCP client toward downstream servers:** Connects to the actual tool providers and forwards approved tool calls.

The gateway must ensure that protected tool interactions pass through AgentTrap.

Its responsibilities include:

- Exposing the agent-facing MCP interface.
- Receiving tool calls from agents.
- Identifying the agent and session context.
- Validating tool names and arguments.
- Passing requests into the backend security workflow.
- Forwarding permitted requests to downstream MCP servers.
- Returning permitted tool results to the agent.
- Preventing direct access to protected downstream tools outside the gateway's controlled path.

The gateway is not simply an HTTP endpoint that receives tool-call JSON. It must implement the MCP server/client interaction model.

### 4.4 Detection Engine

**Technology:** Python, FastAPI

The detection engine analyzes potentially malicious content and identifies security-relevant signals.

Its responsibilities include:

- Detecting indirect prompt injection.
- Identifying suspicious instructions in untrusted content.
- Detecting sensitive information where applicable.
- Classifying potentially malicious content.
- Producing risk scores and explanatory findings.
- Returning structured analysis results to the backend.

The detection engine does not authorize tool calls and does not execute tools.

It provides analysis that the policy engine can use when evaluating an operation.

This separation is important because a detection score is an assessment of risk, not an authorization decision.

### 4.5 Policy Engine

**Technology:** TypeScript module integrated into the Node.js backend

The policy engine evaluates whether a requested operation is permitted.

It is a deterministic module that runs inside the backend process. It is not planned as a separate microservice.

Its responsibilities include:

- Evaluating agent permissions.
- Checking tool and resource access rules.
- Applying risk-based policy conditions.
- Considering relevant detection findings.
- Determining whether human approval is required.
- Producing an explicit policy decision.

The supported decision outcomes are:

| Decision | Meaning |
|---|---|
| `ALLOW` | The operation satisfies the applicable policy conditions. |
| `BLOCK` | The operation is not permitted. |
| `APPROVAL_REQUIRED` | The operation must wait for an authorized human decision. |

The policy engine should remain independently testable even though it is integrated into the backend.

It must not rely solely on a detection model's score to authorize an operation.

### 4.6 Downstream MCP Tool Servers

**Technology:** MCP-compatible mock server for the initial implementation

Downstream MCP servers provide the actual tools that agents want to use.

For the initial implementation, a mock MCP server provides controlled tools and deterministic test data.

Example tools may include:

- `read_email`
- `read_file`
- `list_files`
- `search_documents`
- `send_email`

The mock environment should include both normal and malicious content so that security scenarios can be reproduced consistently.

The downstream tool server is separate from the gateway. It should not be exposed directly to the agent or the public application interface.

### 4.7 PostgreSQL Database

**Technology:** PostgreSQL 17, Prisma ORM

PostgreSQL provides persistent storage for AgentTrap.

It is used to retain operational and security-related records, including:

- Agent and session information.
- Tool-call records.
- Threat analysis results.
- Security events.
- Policy information.
- Approval requests and decisions.
- Audit records.

The exact schema and relationships are defined in `docs/architecture/database-design.md`.

The backend accesses PostgreSQL through Prisma. Other services should not independently bypass the backend's data-access responsibilities unless a specific architectural requirement is established.

## 5. Communication Architecture

Each component communicates through a defined interface.

| Source | Destination | Communication | Purpose |
|---|---|---|---|
| AI Agent | MCP Gateway | MCP | Discover and request protected tools. |
| MCP Gateway | Backend | Internal application integration | Submit tool requests and receive execution outcomes. |
| Backend | Detection Engine | Internal HTTP | Analyze untrusted content and request context. |
| Backend | Policy Engine | In-process TypeScript calls | Evaluate authorization rules. |
| Backend | Downstream MCP Server | MCP client | Execute approved tool operations. |
| Backend | PostgreSQL | Prisma ORM | Persist and retrieve application data. |
| Frontend | Backend | REST API | Display data and manage application workflows. |

### 5.1 Agent to MCP Gateway

The agent connects to AgentTrap through its agent-facing MCP server.

The agent discovers the tools exposed by the gateway and requests operations through the MCP protocol.

The agent must not receive an unrestricted direct connection to the underlying downstream MCP servers.

### 5.2 Backend to Detection Engine

The backend sends relevant content and context to the detection engine over an internal HTTP interface.

The detection engine returns structured analysis results.

The backend validates and interprets these results before passing relevant information to the policy engine.

The detection service should not be publicly exposed as an independent authorization endpoint.

### 5.3 Backend to Policy Engine

The backend invokes the policy engine directly within the same application process.

This avoids unnecessary network communication for authorization decisions and keeps enforcement orchestration centralized.

The policy engine receives the relevant operation context and detection findings and returns a structured decision.

### 5.4 Backend to Downstream MCP Servers

The backend uses an MCP client to communicate with downstream MCP servers.

A tool call is forwarded only after the required security checks and policy evaluation have permitted execution.

Tool results must be inspected before being returned to the agent. This is necessary because a tool response may contain malicious instructions or sensitive information.

### 5.5 Frontend to Backend

The frontend communicates with the backend through REST APIs.

The API layer provides data and management operations for:

- Dashboard statistics.
- Agent activity.
- Security events and threats.
- Approval workflows.
- Policy management.
- Audit logs.
- Analytics.
- Simulator scenarios.

The API contracts are documented separately under `docs/api/`.

## 6. Security Architecture

Security enforcement is distributed across the request-processing workflow, but the backend remains the central enforcement authority.

### 6.1 Trust Boundaries

AgentTrap operates across several trust boundaries:

| Boundary | Trust consideration |
|---|---|
| AI Agent → Gateway | Agent requests must be validated; the agent is not the authorization authority. |
| External Content → Detection | Webpages, emails, documents, and tool outputs are untrusted input. |
| Backend → Detection Engine | Detection responses must be validated and handled safely. |
| Backend → Policy Engine | Policy inputs must be complete and validated. |
| Gateway → Downstream Tools | Only authorized operations may be forwarded. |
| Downstream Tool Output → Agent | Tool results are untrusted until inspected. |
| Frontend → Backend | API requests require appropriate authentication and authorization. |
| Backend → Database | Database access must be controlled and secrets protected. |

### 6.2 Detection and Authorization Separation

Detection and authorization solve different problems.

**Detection answers:**
- Does the content contain suspicious instructions?
- Is there a possible prompt injection?
- Does the content contain sensitive information?
- How risky does the content or operation appear?

**Authorization answers:**
- Is this agent allowed to use this tool?
- Is the requested resource accessible?
- Does the operation violate a policy?
- Is human approval required?

The detection engine supplies findings. The policy engine evaluates rules. The backend enforces the final outcome.

### 6.3 Request and Response Inspection

AgentTrap must inspect both sides of a tool interaction.

**Before execution:**
- Validate the requested tool and arguments.
- Establish agent and session context.
- Analyze relevant untrusted content.
- Evaluate applicable policy rules.
- Block or request approval where required.

**After execution:**
- Inspect the returned content.
- Identify suspicious instructions or sensitive information.
- Consider data provenance and whether information originating from untrusted sources is being passed to sensitive destinations.
- Prevent unsafe results from being returned to the agent when required by policy.
- Record the execution outcome and relevant security findings.

### 6.4 Approval Controls

Some operations may be permitted only after human approval.

Approval handling must be enforced by the backend, not merely represented in the frontend.

Approval requests should be bound to the exact operation being reviewed, including the relevant agent, tool, arguments, and request context.

Expired or stale approvals must not authorize a changed operation. The backend must revalidate the operation before execution and prevent duplicate execution.

### 6.5 Failure Handling

Security checks must not be silently bypassed when a required component fails.

The system should fail closed when a required detection, policy, or authorization check cannot be completed safely.

Operational errors must be distinguished from security decisions and recorded appropriately.

Detailed threat scenarios and mitigations are documented in `docs/security/threat-model.md`.

## 7. High-Level Request Processing

The following is a conceptual overview of a protected tool interaction:

1. The AI agent requests a tool through the MCP gateway.
2. The gateway passes the request and relevant context into the backend.
3. The backend validates the request and gathers the required context.
4. The detection engine analyzes relevant untrusted content.
5. The policy engine evaluates permissions and security findings.
6. The backend enforces the resulting decision:
   - `BLOCK`: Reject the operation.
   - `APPROVAL_REQUIRED`: Create or retrieve the relevant approval workflow and wait for authorization.
   - `ALLOW`: Continue to controlled execution.
7. The backend forwards the permitted operation to the downstream MCP server.
8. The returned tool output is inspected.
9. The backend records relevant events and execution outcomes.
10. The permitted result is returned to the agent through the MCP gateway.

This is a high-level summary. The detailed sequence, including failure paths, approval handling, and response inspection, belongs in `docs/architecture/request-lifecycle.md`.

## 8. Technology Stack

| Component | Technology | Responsibility |
|---|---|---|
| Frontend | React, TypeScript, Vite | Dashboard and management interface |
| Backend | Node.js 24 LTS, TypeScript, Express | APIs, orchestration, enforcement |
| MCP integration | MCP TypeScript SDK | Agent-facing server and downstream client |
| Detection | Python, FastAPI | Threat and content analysis |
| Policy | TypeScript module | Deterministic authorization |
| Database | PostgreSQL 17 | Persistent application and security data |
| ORM | Prisma | Backend database access |
| Validation | Zod | Runtime validation of application inputs and contracts |
| Logging | Pino | Structured application logging |
| Security middleware | Helmet | HTTP security headers |
| Containerization | Docker, Docker Compose | Local service environment and deployment packaging |

The stack describes the planned architecture. Package versions and deployment configuration should be maintained in the relevant service manifests and setup documentation.

## 9. Runtime and Deployment Topology

The architecture is designed to support independent development and execution of its major components.

During local development:

- The frontend can run as a separate development server.
- The Node.js backend can run independently.
- The detection engine can run as a separate FastAPI service.
- The mock MCP server can run independently.
- PostgreSQL can run in Docker.
- The policy engine runs inside the backend process.

Docker Compose will coordinate the services as the project moves toward an integrated environment.

Internal services should communicate over the appropriate Docker network when containerized. Only interfaces that need external access should be published.

The detection engine and downstream mock MCP server should not be directly exposed to agents or public clients.

Detailed container configuration, networking, environment variables, volumes, and deployment procedures are covered in `docs/architecture/deployment-architecture.md` and `docs/development/docker-setup.md`.

## 10. Current Implementation vs. Target Architecture

This section prevents the architecture from being mistaken for a statement of current implementation completeness.

The latest recorded implementation snapshot was associated with the `feat/end-to-end-flow` branch and had not yet been confirmed as merged into `main`. The following is a historical baseline, not a verified description of the current repository.

| Component | Recorded state | Target state |
|---|---|---|
| Frontend dashboard | Mostly implemented as a frontend-only demo | Integrated with live backend APIs |
| Node.js backend | Partially implemented | Complete orchestration and enforcement layer |
| Agent-facing MCP server | Pending | Functional MCP server for agent connections |
| Downstream MCP integration | Partial | Controlled MCP client and tool execution |
| Detection engine | Partially implemented | Integrated and independently evaluated detection service |
| Policy engine | Reported implemented as an in-process module | Integrated deterministic policy enforcement |
| Mock MCP server | Partially implemented | Reproducible tool environment and attack scenarios |
| PostgreSQL | Docker database setup reported complete | Integrated persistent application storage |
| Authentication and authorization | Pending or incomplete | Protected management APIs and appropriate access controls |
| Output inspection and provenance | Incomplete | Security checks on tool outputs and data flows |
| Docker integration | Partial | Reproducible multi-service development environment |

Implementation status must be updated as work is reviewed, tested, and merged. A component should not be marked complete merely because its code exists; its integration and relevant tests must also be verified.

See `docs/planning/implementation-status.md` for the recorded baseline and `docs/planning/project-roadmap.md` for the project-wide implementation sequence.

## 11. Architectural Constraints

The following constraints should guide future implementation decisions:

1. Protected agent tool calls must pass through the MCP gateway.
2. Downstream tool servers must not be directly accessible to agents outside the controlled gateway path.
3. Detection must remain separate from authorization.
4. The policy engine must remain deterministic and independently testable.
5. The policy engine runs in-process within the backend unless a documented architecture decision changes this.
6. The backend is responsible for enforcing policy decisions.
7. Tool outputs must be treated as untrusted input and inspected before returning them to the agent.
8. Approval decisions must be bound to the exact operation being approved.
9. Security-relevant actions and outcomes must be auditable.
10. The frontend must not contain authoritative security enforcement logic.
11. Internal services must not be exposed publicly without an explicit requirement.
12. New infrastructure should be introduced only when it solves a demonstrated project requirement.

## 12. Related Documentation

| Document | Purpose |
|---|---|
| `docs/product/PRD-v1.0.md` | Authoritative product requirements |
| `docs/planning/project-roadmap.md` | Project-wide implementation phases |
| `docs/planning/backend-engineering-plan.md` | Backend implementation details |
| `docs/planning/implementation-status.md` | Recorded implementation status |
| `docs/architecture/request-lifecycle.md` | Detailed tool-call lifecycle |
| `docs/architecture/database-design.md` | Database entities and relationships |
| `docs/architecture/deployment-architecture.md` | Deployment and container topology |
| `docs/api/backend-api.md` | Backend REST API contracts |
| `docs/api/detection-api.md` | Backend-to-detection interface |
| `docs/api/policy-contract.md` | Policy engine input and output contract |
| `docs/security/threat-model.md` | Threats, trust boundaries, and mitigations |

---

**Document status:** Architecture reference  
**Scope:** Target system architecture  
**Product requirements:** `docs/product/PRD-v1.0.md` remains authoritative

Changes to the architecture that affect product scope, security guarantees, component responsibilities, or communication contracts should be reviewed and reflected in the relevant documentation.