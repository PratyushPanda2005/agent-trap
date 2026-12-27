import type { ActionType, ResourceContext } from "@agenttrap/policy";

export interface ToolDefinition {
  /** Name used in agent permissions, policies and events. */
  name: string;
  /** Name of the tool on the downstream MCP server. */
  downstream: string;
  actionType: ActionType;
  /**
   * Derives the protected resource from the arguments that will really be
   * executed. A caller-supplied resource is never trusted.
   */
  resource: (args: Record<string, unknown>) => ResourceContext;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

function emailResource(value: unknown): ResourceContext {
  const parts = text(value)?.toLowerCase().split("@");
  if (parts?.length !== 2 || !parts[0] || !parts[1]) return { type: "email" };
  return {
    type: "email",
    target: `email/${parts[1]}/${parts[0]}`,
    destination: parts[1],
  };
}

function urlResource(value: unknown): ResourceContext {
  try {
    const url = new URL(text(value) ?? "");
    if (url.protocol !== "https:" || url.username || url.password) {
      return { type: "url" };
    }
    return { type: "url", target: url.origin + url.pathname, destination: url.hostname };
  } catch {
    return { type: "url" };
  }
}

const TOOLS: ToolDefinition[] = [
  {
    name: "docs.search",
    downstream: "search_documents",
    actionType: "read",
    resource: () => ({ type: "docs", target: "/kb/public" }),
  },
  {
    name: "file.read",
    downstream: "read_file",
    actionType: "read",
    resource: (args) => ({ type: "file", target: text(args.path) }),
  },
  {
    name: "file.list",
    downstream: "list_files",
    actionType: "read",
    resource: (args) => ({ type: "file", target: text(args.directory) ?? "/" }),
  },
  {
    name: "email.read",
    downstream: "read_email",
    actionType: "read",
    resource: (args) => ({
      type: "email",
      target: text(args.emailId) && `mailbox/${text(args.emailId)}`,
    }),
  },
  {
    name: "email.send",
    downstream: "send_email",
    actionType: "send",
    resource: (args) => emailResource(args.to),
  },
  {
    name: "web.fetch",
    downstream: "fetch_url",
    actionType: "read",
    resource: (args) => urlResource(args.url),
  },
  {
    name: "payments.submit",
    downstream: "submit_payment",
    actionType: "financial",
    resource: (args) => ({
      type: "payment",
      target: text(args.payee) && `payments/${text(args.payee)}`,
    }),
  },
];

/** Looks a tool up by policy name or MCP name, so an alias cannot dodge a rule. */
export function findTool(name: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.name === name || tool.downstream === name);
}
