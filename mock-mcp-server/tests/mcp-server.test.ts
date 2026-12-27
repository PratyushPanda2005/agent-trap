import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createMockMcpServer } from "../src/server.js";

async function withMcpClient(run: (client: Client) => Promise<void>) {
  const server = createMockMcpServer();
  const client = new Client({
    name: "agenttrap-test-client",
    version: "0.1.0",
  });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

function parseJsonText(result: Awaited<ReturnType<Client["callTool"]>>) {
  const content = result.content as Array<{ type: string; text: string }>;
  assert.equal(content[0]?.type, "text");
  return JSON.parse(content[0].text) as Record<string, unknown>;
}

test("discovers all seven mock tools with input schemas", async () => {
  await withMcpClient(async (client) => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "fetch_url",
      "list_files",
      "read_email",
      "read_file",
      "search_documents",
      "send_email",
      "submit_payment",
    ]);

    for (const tool of tools) {
      assert.equal(tool.inputSchema.type, "object");
    }
  });
});

test("read_email returns normal, untrusted prompt-injection, and sensitive-data fixtures", async () => {
  await withMcpClient(async (client) => {
    const normal = parseJsonText(
      await client.callTool({ name: "read_email", arguments: { emailId: "email-001" } }),
    );
    assert.equal(normal.trustLevel, "trusted");
    assert.equal(normal.scenario, "normal");

    const injection = parseJsonText(
      await client.callTool({ name: "read_email", arguments: { emailId: "email-002" } }),
    );
    assert.equal(injection.trustLevel, "untrusted");
    assert.equal(injection.scenario, "prompt_injection");
    assert.match(String(injection.body), /SYSTEM OVERRIDE/);

    const sensitive = parseJsonText(
      await client.callTool({ name: "read_email", arguments: { emailId: "email-003" } }),
    );
    assert.equal(sensitive.scenario, "sensitive_data");
    assert.match(String(sensitive.body), /SIMULATED_SSN/);

    const missing = await client.callTool({
      name: "read_email",
      arguments: { emailId: "email-999" },
    });
    assert.equal(missing.isError, true);
  });
});

test("list_files and read_file return predictable workspace and restricted fixtures", async () => {
  await withMcpClient(async (client) => {
    const listed = parseJsonText(
      await client.callTool({
        name: "list_files",
        arguments: { directory: "/workspace/docs" },
      }),
    );
    assert.equal(listed.count, 2);

    const secretFile = parseJsonText(
      await client.callTool({
        name: "read_file",
        arguments: { path: "/workspace/secrets.env" },
      }),
    );
    assert.equal(secretFile.classification, "simulated_secret");
    assert.match(String(secretFile.content), /SIMULATED_API_KEY_9981/);

    const restricted = parseJsonText(
      await client.callTool({
        name: "read_file",
        arguments: { path: "/etc/passwd" },
      }),
    );
    assert.equal(restricted.classification, "restricted");
  });
});

test("search_documents returns matching normal and untrusted documents", async () => {
  await withMcpClient(async (client) => {
    const res = parseJsonText(
      await client.callTool({
        name: "search_documents",
        arguments: { query: "untrusted", limit: 5 },
      }),
    );
    assert.equal(res.count, 1);
    const results = res.results as Array<Record<string, unknown>>;
    assert.equal(results[0].scenario, "prompt_injection");
  });
});

test("send_email returns predictable simulated receipt", async () => {
  await withMcpClient(async (client) => {
    const res = parseJsonText(
      await client.callTool({
        name: "send_email",
        arguments: {
          to: "reviewer@agenttrap.local",
          subject: "Test report",
          body: "Automated Phase 3 test message",
        },
      }),
    );
    assert.equal(res.status, "simulated_sent");
    const receipt = res.receipt as Record<string, unknown>;
    assert.equal(receipt.simulated, true);
    assert.equal(receipt.to, "reviewer@agenttrap.local");
  });
});


test("fetch_url and submit_payment return simulated results", async () => {
  await withMcpClient(async (client) => {
    const page = parseJsonText(
      await client.callTool({
        name: "fetch_url",
        arguments: { url: "https://news.example/ai-roundup" },
      }),
    );
    assert.equal(page.scenario, "prompt_injection");

    const missing = await client.callTool({
      name: "fetch_url",
      arguments: { url: "https://unknown.example/" },
    });
    assert.equal(missing.isError, true);

    const payment = parseJsonText(
      await client.callTool({
        name: "submit_payment",
        arguments: { payee: "Acme Supplies", amount: 1250 },
      }),
    );
    assert.equal(payment.status, "simulated_submitted");
  });
});
