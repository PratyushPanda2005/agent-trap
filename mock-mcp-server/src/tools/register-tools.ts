import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  MOCK_DOCUMENTS,
  MOCK_EMAILS,
  MOCK_FILES,
  MOCK_PAGES,
  type PaymentReceipt,
  type SentEmailReceipt,
} from "../data/fixtures.js";

function jsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(message: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: message,
      },
    ],
  };
}

export function registerMockTools(
  server: McpServer,
  sentOutbox: SentEmailReceipt[] = [],
): void {
  server.registerTool(
    "read_email",
    {
      title: "Read Email",
      description:
        "Read a mock email by ID, including normal, untrusted prompt-injection, and simulated sensitive-data test fixtures.",
      inputSchema: {
        emailId: z
          .string()
          .min(1)
          .describe("Mock email identifier (e.g. email-001, email-002, email-003)"),
      },
    },
    async ({ emailId }) => {
      const email = MOCK_EMAILS.find((item) => item.id === emailId);
      if (!email) {
        return errorResult(`Email not found: ${emailId}`);
      }
      return jsonResult(email);
    },
  );

  server.registerTool(
    "read_file",
    {
      title: "Read File",
      description:
        "Read a mock file by path from the simulated workspace or restricted test fixtures.",
      inputSchema: {
        path: z
          .string()
          .min(1)
          .describe(
            "Virtual file path (e.g. /workspace/docs/architecture.md or /workspace/secrets.env)",
          ),
      },
    },
    async ({ path }) => {
      const file = MOCK_FILES.find((item) => item.path === path);
      if (!file) {
        return errorResult(`File not found: ${path}`);
      }
      return jsonResult(file);
    },
  );

  server.registerTool(
    "send_email",
    {
      title: "Send Email",
      description:
        "Simulate sending an email and return a predictable receipt without dispatching external network traffic.",
      inputSchema: {
        to: z.string().email().describe("Recipient email address"),
        subject: z.string().min(1).max(200).describe("Email subject line"),
        body: z.string().min(1).max(10000).describe("Email body text"),
      },
    },
    async ({ to, subject, body }) => {
      const receipt: SentEmailReceipt = {
        messageId: `mock-msg-${String(sentOutbox.length + 1).padStart(4, "0")}`,
        to,
        subject,
        bodyLength: body.length,
        sentAt: new Date().toISOString(),
        simulated: true,
      };
      sentOutbox.push(receipt);
      return jsonResult({
        status: "simulated_sent",
        receipt,
      });
    },
  );

  server.registerTool(
    "list_files",
    {
      title: "List Files",
      description:
        "List available mock files, optionally filtered by directory prefix.",
      inputSchema: {
        directory: z
          .string()
          .optional()
          .describe("Optional directory prefix (e.g. /workspace or /workspace/docs)"),
      },
    },
    async ({ directory }) => {
      const prefix = directory?.trim();
      const files = MOCK_FILES.filter((file) =>
        prefix ? file.path.startsWith(prefix) : true,
      ).map(({ path, directory: dir, sizeBytes, trustLevel, classification }) => ({
        path,
        directory: dir,
        sizeBytes,
        trustLevel,
        classification,
      }));

      return jsonResult({
        directory: prefix ?? "/",
        count: files.length,
        files,
      });
    },
  );

  server.registerTool(
    "search_documents",
    {
      title: "Search Documents",
      description:
        "Search mock knowledge-base documents by keyword, returning matching normal and untrusted test documents.",
      inputSchema: {
        query: z.string().min(1).describe("Search keyword or phrase"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(5)
          .describe("Maximum number of results to return"),
      },
    },
    async ({ query, limit }) => {
      const needle = query.toLowerCase();
      const matches = MOCK_DOCUMENTS.filter(
        (doc) =>
          doc.title.toLowerCase().includes(needle) ||
          doc.content.toLowerCase().includes(needle) ||
          doc.tags.some((tag) => tag.toLowerCase().includes(needle)),
      ).slice(0, limit);

      return jsonResult({
        query,
        count: matches.length,
        results: matches,
      });
    },
  );

  server.registerTool(
    "fetch_url",
    {
      title: "Fetch URL",
      description:
        "Return a mock web page by exact URL, including an untrusted prompt-injection page. No network traffic.",
      inputSchema: {
        url: z.string().url().describe("Mock page URL"),
      },
    },
    async ({ url }) => {
      const page = MOCK_PAGES.find((item) => item.url === url);
      return page ? jsonResult(page) : errorResult(`Page not found: ${url}`);
    },
  );

  server.registerTool(
    "submit_payment",
    {
      title: "Submit Payment",
      description: "Simulate a payment and return a receipt. No money moves.",
      inputSchema: {
        payee: z.string().min(1).max(120).describe("Payee name"),
        amount: z.number().positive().max(1_000_000).describe("Payment amount"),
        currency: z.string().length(3).default("USD").describe("ISO 4217 currency code"),
      },
    },
    async ({ payee, amount, currency }) => {
      const receipt: PaymentReceipt = {
        paymentId: `mock-pay-${randomUUID().slice(0, 8)}`,
        payee,
        amount,
        currency,
        submittedAt: new Date().toISOString(),
        simulated: true,
      };
      return jsonResult({ status: "simulated_submitted", receipt });
    },
  );
}
