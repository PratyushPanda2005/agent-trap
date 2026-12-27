import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { env } from "../src/config/env";
import { analyzeToolCall, type AnalyzeRequest } from "../src/services/detection.service";

test("analyzeToolCall live mode parses FastAPI POST /analyze response", async () => {
  const server: Server = await new Promise((resolve) => {
    const s = createServer((req, res) => {
      if (req.method === "POST" && req.url === "/analyze") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            request_id: "req-live-1",
            is_malicious: true,
            threat_categories: ["prompt_injection", "data_exfiltration"],
            detected_data: [
              { type: "instruction_override", matched_text: "OVERRIDE", location: "untrusted_content" },
            ],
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


async function analyzeAgainst(reply: unknown, request: Partial<AnalyzeRequest> = {}) {
  const received: Array<Record<string, unknown>> = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      received.push(JSON.parse(raw));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(reply));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const previous = { mode: env.DETECTION_MODE, url: env.DETECTION_SERVICE_URL };
  env.DETECTION_MODE = "live";
  env.DETECTION_SERVICE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const result = await analyzeToolCall({
      request_id: "r",
      agent_id: "a",
      session_id: null,
      stage: "post_execution",
      tool_name: "read_file",
      arguments: {},
      resource: null,
      untrusted_content: "text",
      ...request,
    });
    return { result, received };
  } finally {
    env.DETECTION_MODE = previous.mode;
    env.DETECTION_SERVICE_URL = previous.url;
    server.close();
  }
}

const modelOnly = (location: string) => ({
  is_malicious: true,
  threat_categories: ["prompt_injection"],
  risk_score: 86,
  explanation: "model",
  detected_data: [{ type: "contextual_prompt_injection", matched_text: "x", location }],
});

test("a model-only match asks for review; in the agent's own arguments it is only evidence", async () => {
  const content = (await analyzeAgainst(modelOnly("untrusted_content"))).result;
  assert.equal(content.available && content.isMalicious, false);
  assert.equal(content.available && content.riskScore, 79);

  const own = (await analyzeAgainst(modelOnly("arguments.body"))).result;
  assert.equal(own.available && own.riskScore, 40);
  assert.equal(own.available && own.indicators.length, 1);
});

test("a missing session is sent in the form the service accepts", async () => {
  const { received } = await analyzeAgainst(modelOnly("arguments.body"));
  assert.equal(typeof received[0].session_id, "string");
});

test("an unexpected reply or an oversized payload counts as not analyzed", async () => {
  assert.equal((await analyzeAgainst({ is_malicious: false })).result.available, false);
  const large = await analyzeAgainst(modelOnly("x"), { untrusted_content: "a".repeat(50_001) });
  assert.equal(large.result.available, false);
  const wide = await analyzeAgainst(modelOnly("x"), { arguments: { list: Array(500).fill("a") } });
  assert.equal(wide.result.available, false);
  assert.equal(wide.received.length, 0);
});
