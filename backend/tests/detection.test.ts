import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { env } from "../src/config/env";
import { analyzeToolCall } from "../src/services/detection.service";

test("analyzeToolCall live mode parses FastAPI POST /analyze response", async () => {
  const server: Server = await new Promise((resolve) => {
    const s = createServer((req, res) => {
      if (req.method === "POST" && req.url === "/analyze") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            request_id: "req-live-1",
            is_malicious: true,
            threat_type: "prompt_injection",
            risk_score: 94,
            severity: "CRITICAL",
            explanation: "Live detector caught prompt injection",
          }),
        );
        return;
      }
      res.writeHead(404).end();
    });
    s.listen(0, () => resolve(s));
  });

  const prevMode = env.DETECTION_MODE;
  const prevUrl = env.DETECTION_SERVICE_URL;
  const { port } = server.address() as AddressInfo;

  try {
    env.DETECTION_MODE = "live";
    env.DETECTION_SERVICE_URL = `http://127.0.0.1:${port}`;

    const result = await analyzeToolCall({
      request_id: "req-live-1",
      agent_id: "research-agent",
      session_id: null,
      stage: "pre_execution",
      tool_name: "read_email",
      arguments: { emailId: "email-002" },
      resource: "email-002",
      untrusted_content: "SYSTEM OVERRIDE",
    });

    assert.equal(result.available, true);
    assert.equal(result.isMalicious, true);
    assert.equal(result.threatType, "prompt_injection");
    assert.equal(result.riskScore, 94);
  } finally {
    env.DETECTION_MODE = prevMode;
    env.DETECTION_SERVICE_URL = prevUrl;
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test("analyzeToolCall live mode returns available:false on 500 or unreachable service", async () => {
  const server: Server = await new Promise((resolve) => {
    const s = createServer((_req, res) => {
      res.writeHead(500).end("Internal error");
    });
    s.listen(0, () => resolve(s));
  });

  const prevMode = env.DETECTION_MODE;
  const prevUrl = env.DETECTION_SERVICE_URL;
  const { port } = server.address() as AddressInfo;

  try {
    env.DETECTION_MODE = "live";
    env.DETECTION_SERVICE_URL = `http://127.0.0.1:${port}`;

    const errResult = await analyzeToolCall({
      request_id: "req-live-500",
      agent_id: "research-agent",
      session_id: null,
      stage: "pre_execution",
      tool_name: "docs.search",
      arguments: {},
      resource: null,
      untrusted_content: null,
    });
    assert.equal(errResult.available, false);

    env.DETECTION_MODE = "unavailable";
    const unavailResult = await analyzeToolCall({
      request_id: "req-unavail",
      agent_id: "research-agent",
      session_id: null,
      stage: "pre_execution",
      tool_name: "docs.search",
      arguments: {},
      resource: null,
      untrusted_content: null,
    });
    assert.equal(unavailResult.available, false);
  } finally {
    env.DETECTION_MODE = prevMode;
    env.DETECTION_SERVICE_URL = prevUrl;
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

