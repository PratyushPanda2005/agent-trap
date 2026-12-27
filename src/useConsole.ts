import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_URL,
  call,
  SignInRequired,
  title,
  toEntry,
  type ApiAgent,
  type ApiApproval,
  type ApiAudit,
  type ApiDashboard,
  type ApiEvent,
  type ApiEventDetail,
  type ApiHealth,
  type ApiPolicy,
  type ApiRun,
  type ApiScenario,
} from "./api";
import {
  agents as demoAgents,
  levels,
  scenarios as demoScenarios,
  seed,
  simulate,
  type Entry,
} from "./demo";

export const clock = (time: number) =>
  new Date(time).toTimeString().slice(0, 8);

export interface AgentRow {
  id: string;
  name: string;
  status: string;
  environment: string;
  lastSeen: number | null;
  tools: string[];
  denied: string[];
  resources: string[];
  events: Entry[];
}
export interface AuditRow {
  id: string;
  time: number;
  action: string;
  actor: string;
  agent: string;
  decision: string;
  reason: string;
  event?: { key?: string; id: number };
}
export interface PolicyRow {
  id: string;
  name: string;
  scope: string;
  review: number;
  block: number;
  active: boolean;
}
export interface ScenarioRow {
  id: string;
  title: string;
  description: string;
  tool: string;
  expected: string;
}
export interface RunSummary {
  results: ApiRun[];
  metrics: Record<string, number>;
}
export interface View {
  live: boolean;
  loading: boolean;
  error: string;
  /** Set when the API wants a key; holds the message to show. */
  signIn: string;
  retry: () => void;
  metrics: number[];
  /** Seeded history counted in the metrics. */
  samples: number;
  bins: Record<string, number | string>[];
  recent: Entry[];
  rows: Entry[];
  total: number;
  pending: number;
  agents: AgentRow[];
  audit: AuditRow[];
  policies: PolicyRow[];
  scenarios: ScenarioRow[];
  health: ApiHealth | null;
  runScenario: (id: string) => Promise<Entry>;
  runAll?: () => Promise<RunSummary>;
  decide: (entry: Entry, decision: string, note: string) => Promise<void>;
  execute?: (entry: Entry) => Promise<string>;
  savePolicy: (
    policy: PolicyRow,
    review: number,
    block: number,
  ) => Promise<void>;
  setAgentStatus?: (agent: AgentRow, status: string) => Promise<void>;
  newSession?: (agent: AgentRow) => Promise<void>;
}
interface Query {
  page: number;
  hours: number;
  query: string;
  filter: string;
}

function useDemo({ page, hours, query, filter }: Query): View {
  const [events, setEvents] = useState<Entry[]>(seed);
  const [threshold, setThreshold] = useState(60);
  const now = Date.now(),
    windowMs = hours * 3600000;
  const recent = events.filter((e) => now - e.time < windowMs);
  const threats = recent.filter((e) => e.risk >= 50);
  const pending = events.filter((e) => e.decision === "Review");
  const data =
    page === 0
      ? threats.slice(0, 6)
      : page === 4
        ? pending
        : page === 3
          ? events.filter((e) => e.risk >= 50)
          : events;
  const rows = data.filter(
    (e) =>
      (!filter || [e.agent, e.severity, e.decision].includes(filter)) &&
      Object.values(e).join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  return {
    live: false,
    loading: false,
    error: "",
    signIn: "",
    retry: () => {},
    metrics: [
      new Set(recent.map((e) => e.agent)).size,
      recent.length,
      threats.length,
      recent.filter((e) => e.decision === "Blocked").length,
      pending.length,
    ],
    samples: 0,
    bins: Array.from({ length: 24 }, (_, i) => {
      const start = now - windowMs + (i * windowMs) / 24;
      const bin = threats.filter(
        (e) => e.time >= start && e.time < start + windowMs / 24,
      );
      return {
        label: clock(start).slice(0, 5),
        ...Object.fromEntries(
          levels.map((l) => [l, bin.filter((e) => e.severity === l).length]),
        ),
      };
    }),
    recent: recent.slice(0, 5),
    rows,
    total: rows.length,
    pending: pending.length,
    agents: demoAgents.map((name) => {
      const list = events.filter((e) => e.agent === name);
      return {
        id: name,
        name,
        status: "Active",
        environment: "sandbox",
        lastSeen: list[0]?.time ?? null,
        tools: [],
        denied: [],
        resources: [],
        events: list.slice(0, 6),
      };
    }),
    audit: rows.map((e) => ({
      id: String(e.id),
      time: e.time,
      action: e.type,
      actor: "demo",
      agent: e.agent,
      decision: e.decision,
      reason: e.note || e.summary,
      event: { id: e.id },
    })),
    policies: [
      {
        id: "demo",
        name: "Demo risk policy",
        scope: "All agents",
        review: threshold,
        block: 80,
        active: true,
      },
    ],
    scenarios: demoScenarios.map(([name, tool, summary, risk], i) => ({
      id: String(i),
      title: name,
      description: summary,
      tool,
      expected: `Risk ${risk}`,
    })),
    health: null,
    runScenario: async (id) => {
      const entry = simulate(+id, events[0].id + 1, Date.now(), threshold);
      setEvents([entry, ...events]);
      return entry;
    },
    decide: async (entry, decision, note) =>
      setEvents(
        events.map((e) => (e.id === entry.id ? { ...e, note, decision } : e)),
      ),
    savePolicy: async (_policy, review) => setThreshold(review),
  };
}

const POLL_MS = 4000;
type Loaded = Omit<
  View,
  | "live"
  | "loading"
  | "error"
  | "signIn"
  | "retry"
  | "runScenario"
  | "runAll"
  | "decide"
  | "execute"
  | "savePolicy"
  | "setAgentStatus"
  | "newSession"
>;
const empty: Loaded = {
  metrics: [],
  samples: 0,
  bins: [],
  recent: [],
  rows: [],
  total: 0,
  pending: 0,
  agents: [],
  audit: [],
  policies: [],
  scenarios: [],
  health: null,
};

const toAgent = (a: ApiAgent): AgentRow => ({
  id: a.id,
  name: a.name,
  status: title(a.status),
  environment: a.environment,
  lastSeen: a.lastSeenAt ? Date.parse(a.lastSeenAt) : null,
  tools: a.allowedTools,
  denied: a.deniedTools,
  resources: a.allowedResources,
  events: a.events.map((e) => toEntry({ ...e, agent: { name: a.name } })),
});

/** Loads only what the open page shows; filters run on the server. */
async function load(
  { page, hours, query, filter }: Query,
  agentIds: Map<string, string>,
  signal: AbortSignal,
): Promise<Partial<Loaded>> {
  const get = <T>(path: string) => call<T>(path, { signal });
  const params = new URLSearchParams({ limit: "100" });
  if (query.trim()) params.set("search", query.trim());
  if (levels.includes(filter)) params.set("severity", filter.toUpperCase());
  else if (agentIds.has(filter)) params.set("agentId", agentIds.get(filter)!);
  else if (filter) params.set("decision", filter.toUpperCase());

  if (page === 0) {
    const [dashboard, threats] = await Promise.all([
      get<ApiDashboard>(`/analytics/dashboard?hours=${hours}`),
      get<ApiEvent[]>(`/threats?hours=${hours}&limit=6`),
    ]);
    const { metrics: m, severityTimeline, recentActivity } = dashboard.data;
    return {
      metrics: [
        m.activeAgents,
        m.toolCalls,
        m.threatsDetected,
        m.actionsBlocked,
        m.pendingApprovals,
      ],
      samples: m.sampleEvents,
      bins: severityTimeline.map((bin) => ({
        label: clock(Date.parse(bin.start)).slice(0, 5),
        ...Object.fromEntries(levels.map((l) => [l, bin[l.toUpperCase()]])),
      })),
      recent: recentActivity.map((e) => toEntry(e)),
      rows: threats.data.map((e) => toEntry(e)),
      total: threats.total,
    };
  }
  if (page === 1 || page === 3) {
    const { data, total } = await get<ApiEvent[]>(
      `/${page === 1 ? "events" : "threats"}?${params}`,
    );
    return { rows: data.map((e) => toEntry(e)), total };
  }
  if (page === 4) {
    const [waiting, approved] = await Promise.all([
      get<ApiApproval[]>("/approvals?status=PENDING&limit=100"),
      get<ApiApproval[]>("/approvals?status=APPROVED&limit=100"),
    ]);
    const runnable = approved.data.filter(
      (a) => !a.usedAt && Date.parse(a.expiresAt) > Date.now(),
    );
    const rows = [...waiting.data, ...runnable]
      .filter((a) => a.event)
      .map((a) => ({
        ...toEntry({ ...a.event!, agent: a.agent }, a),
        execution: "Waiting, not run",
      }))
      .filter(
        (e) =>
          (!filter || [e.agent, e.severity, e.decision].includes(filter)) &&
          [e.id, e.agent, e.tool, e.type, e.summary]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      );
    return { rows, total: rows.length };
  }
  if (page === 5) {
    const { data } = await get<ApiPolicy[]>("/policies");
    return {
      policies: data.map((p) => ({
        id: p.id,
        name: p.name,
        scope:
          [p.agent?.name, p.toolName].filter(Boolean).join(" · ") ||
          "All agents",
        review: p.reviewThreshold,
        block: p.blockThreshold,
        active: p.isActive,
      })),
    };
  }
  if (page === 6) {
    const { data } = await get<ApiScenario[]>("/simulator/scenarios");
    return {
      scenarios: data.map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        tool: s.toolName,
        expected: "Expect " + outcome(s.expectedDecision).toLowerCase(),
      })),
    };
  }
  if (page === 7) {
    params.delete("severity");
    const { data, total } = await get<ApiAudit[]>(`/audit-logs?${params}`);
    return { audit: data.map(toAudit), total };
  }
  if (page === 8)
    return { health: (await get<ApiHealth>("/health/integrations")).data };
  return {};
}

export const toAudit = (a: ApiAudit): AuditRow => ({
  id: a.id,
  time: Date.parse(a.createdAt),
  action: title(a.action.replace(/^GATEWAY_/, "").replaceAll("_", " ")),
  actor: a.actor,
  agent: a.agent?.name ?? "",
  decision: a.decision ? title(a.decision) : "",
  reason: a.reason,
  event: a.event ? { key: a.event.id, id: a.event.eventNumber } : undefined,
});

export const outcome = (decision: string) =>
  ({ ALLOW: "Allowed", BLOCK: "Blocked", APPROVAL_REQUIRED: "Review" })[
    decision
  ] ?? decision;

function useLive(q: Query): View {
  const [data, setData] = useState(empty);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState("");
  const [loadedPage, setLoadedPage] = useState(-1);
  const [version, setVersion] = useState(0);
  const agentIds = useRef(new Map<string, string>());
  const { page, hours, query, filter } = q;

  useEffect(() => {
    if (page < 0) return;
    const controller = new AbortController();
    let timer = 0;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const [agents, waiting] = await Promise.all([
            call<ApiAgent[]>("/agents?limit=100", controller),
            call<ApiApproval[]>(
              "/approvals?status=PENDING&limit=1",
              controller,
            ),
          ]);
          agentIds.current = new Map(agents.data.map((a) => [a.name, a.id]));
          const next = await load(
            { page, hours, query, filter },
            agentIds.current,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setData((old) => ({
            ...old,
            ...next,
            agents: agents.data.map(toAgent),
            pending: waiting.total,
          }));
          setLoadedPage(page);
          setError("");
          setSignIn("");
        } catch (e) {
          if (controller.signal.aborted) return;
          if (e instanceof SignInRequired) {
            setData(empty);
            setLoadedPage(-1);
            setSignIn(e.message);
            return;
          }
          setError((e as Error).message);
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, query ? 250 : 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [page, hours, query, filter, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const act = async <T>(run: () => Promise<T>) => {
    try {
      return await run();
    } finally {
      refresh();
    }
  };
  const ready = loadedPage === page;
  return {
    ...data,
    rows: ready ? data.rows : [],
    live: true,
    loading: !ready && !error && !signIn,
    error,
    signIn,
    retry: refresh,
    runScenario: (id) =>
      act(async () => {
        const run = await call<ApiRun>("/simulator/run", {
          method: "POST",
          body: { scenarioId: id },
        });
        return toEntry(await loadEvent(run.data.eventId));
      }),
    runAll: () =>
      act(
        async () =>
          (await call<RunSummary>("/simulator/run-all", { method: "POST" }))
            .data,
      ),
    decide: (entry, decision, reviewerNote) =>
      act(async () => {
        await call(`/approvals/${entry.approval!.id}/decision`, {
          method: "POST",
          body: { decision: decision.toUpperCase(), reviewerNote },
        });
      }),
    execute: (entry) =>
      act(async () => {
        const { data: run } = await call<{
          executed: boolean;
          outputWithheld: boolean;
        }>(`/gateway/approvals/${entry.approval!.id}/execute`, {
          method: "POST",
          body: {},
        });
        if (run.outputWithheld) return "Ran, but the output was withheld";
        return run.executed ? "Ran successfully" : "The tool returned an error";
      }),
    savePolicy: (policy, reviewThreshold, blockThreshold) =>
      act(async () => {
        await call(`/policies/${policy.id}`, {
          method: "PATCH",
          body: { reviewThreshold, blockThreshold },
        });
      }),
    setAgentStatus: (agent, status) =>
      act(async () => {
        await call(`/agents/${agent.id}`, {
          method: "PATCH",
          body: { status },
        });
      }),
    newSession: (agent) =>
      act(async () => {
        await call(`/agents/${agent.id}/sessions`, {
          method: "POST",
          body: {},
        });
      }),
  };
}

export const loadEvent = async (key: string) =>
  (await call<ApiEventDetail>(`/events/${key}`)).data;

export const useConsole = API_URL ? useLive : useDemo;
