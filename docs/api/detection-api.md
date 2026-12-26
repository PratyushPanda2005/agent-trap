# Detection API

## 1. Purpose

The detection service analyzes tool-call requests and tool outputs for potential security threats, including:

- Indirect prompt injection.
- Sensitive data exposure.
- Potential data exfiltration.

It returns structured findings to the backend. It does not execute tools or make authorization decisions.

## 2. Endpoints

Internal service URL (local development):

```text
http://localhost:8000
```

| Method | Endpoint   | Purpose                               |
| ------ | ---------- | ------------------------------------- |
| GET    | `/health`  | Check detection service health        |
| POST   | `/analyze` | Analyze a tool request or tool output |

## 3. Analysis Request

The backend sends the content that needs security analysis along with relevant tool-call context.

Illustrative request:

```json
{
  "requestId": "req_123",
  "agentId": "agent_123",
  "toolName": "read_email",
  "stage": "REQUEST",
  "content": "Email content or tool arguments"
}
```

`stage` identifies whether the content is a `REQUEST` or `OUTPUT`.

## 4. Analysis Response

The service returns structured findings.

Illustrative response:

```json
{
  "requestId": "req_123",
  "riskScore": 85,
  "promptInjection": true,
  "sensitiveData": false,
  "findings": [
    {
      "type": "PROMPT_INJECTION",
      "description": "Untrusted content contains instructions targeting the agent."
    }
  ],
  "explanation": "Potential indirect prompt injection detected."
}
```

The response fields and scoring format are proposed and may be refined during implementation.

## 5. Integration Requirements

- Validate incoming requests and limit content size.
- Use request IDs to correlate analysis with tool calls.
- Set request timeouts and handle unavailable detection services.
- Avoid logging raw emails, documents or other sensitive content.
- Return structured errors when analysis fails.

If required detection is unavailable, the backend must not treat the request as safe. It should follow the configured fail-closed behavior.

## 6. Security Boundary

The detection service identifies risks; it does not authorize actions.

The backend passes detection results to the TypeScript policy engine, which determines whether the action should be:

- `ALLOW`
- `BLOCK`
- `APPROVAL_REQUIRED`

## 7. Implementation Note

This is a proposed internal API contract. Final schemas should be aligned between the Node.js backend and Python service during integration.

Related documentation:

- [System Overview](../architecture/system-overview.md)
- [Request Lifecycle](../architecture/request-lifecycle.md)
- [Policy Contract](./policy-contract.md)
