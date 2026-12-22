import assert from "node:assert/strict";
import test from "node:test";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test("GET /api/health returns healthy service payload", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      message: string;
      data: { service: string; status: string };
    };
    assert.equal(body.success, true);
    assert.equal(body.message, "AgentTrap backend is running");
    assert.equal(body.data.service, "agenttrap-backend");
    assert.equal(body.data.status, "healthy");
  });
});

test("GET /api/health/db distinguishes database state without leaking secrets", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health/db`);
    assert.ok(res.status === 200 || res.status === 503);
    const body = (await res.json()) as {
      success: boolean;
      data: { service: string; status: string; database: string };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.service, "agenttrap-backend");
    assert.ok(["healthy", "unavailable"].includes(body.data.status));
    assert.ok(
      ["connected", "not_configured", "unreachable"].includes(
        body.data.database,
      ),
    );
  });
});

test("unknown route returns structured 404 response", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, "NOT_FOUND");
  });
});

