import Landing from "./Landing";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Activity,
  Bot,
  TriangleAlert,
  ListChecks,
  SlidersHorizontal,
  FlaskConical,
  ScrollText,
  Settings,
  ArrowUpRight,
  Clock,
  ChevronRight,
  Play,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Badge } from "./Badge";
import { Detail } from "./Detail";
import { Policies } from "./Policies";
import { Account, AuthProvider, SignInPanel } from "./Auth";
import { signedIn, signOut } from "./api";
import { levels, type Entry } from "./demo";
import { clock, outcome, useConsole, type RunSummary } from "./useConsole";
import "./metal.css";
import "./style.css";
const names = [
  "Overview",
  "Live Monitor",
  "Agents",
  "Threats",
  "Approvals",
  "Policies",
  "Attack Simulator",
  "Audit Logs",
  "Settings",
];
const paths = [
  "/dashboard",
  "/monitor",
  "/agents",
  "/threats",
  "/approvals",
  "/policies",
  "/simulator",
  "/audit-logs",
  "/settings",
];
const icons = [
  LayoutDashboard,
  Activity,
  Bot,
  TriangleAlert,
  ListChecks,
  SlidersHorizontal,
  FlaskConical,
  ScrollText,
  Settings,
];
const finishes = [
  "steel",
  "violet",
  "jade",
  "rose",
  "jade",
  "steel",
  "gold",
  "violet",
  "steel",
];
const colors = ["#CE4755", "#E18336", "#8465C2", "#4582BD"];
function EventGrid({
  rows,
  open,
}: {
  rows: Entry[];
  open: (event: Entry) => void;
}) {
  const [limit, setLimit] = useState(24);
  return (
    <>
      <div className="event-grid">
        {rows.slice(0, limit).map((e) => (
          <button className="event-card" key={e.id} onClick={() => open(e)}>
            <span className="event-meta">
              <code>#{e.id}</code>
              <time>{clock(e.time)}</time>
              <ArrowUpRight />
            </span>
            <strong>{e.type}</strong>
            <span className="event-agent">
              <Bot />
              {e.agent}
            </span>
            <code>{e.tool}</code>
            <span className="event-status">
              <Badge value={e.decision} />
              <Badge value={e.severity} />
              <span>Risk {e.risk}</span>
            </span>
          </button>
        ))}
      </div>
      {limit < rows.length && (
        <button className="more-events" onClick={() => setLimit(limit + 24)}>
          Show more events ({limit} of {rows.length})
        </button>
      )}
    </>
  );
}
function App() {
  const { pathname } = useLocation();
  const page = paths.indexOf(pathname);
  const [detail, open] = useState<Entry | null>(null),
    [hours, setHours] = useState(24),
    [query, search] = useState(""),
    [filter, select] = useState(""),
    [notice, notify] = useState(""),
    [running, setRunning] = useState(""),
    [summary, setSummary] = useState<RunSummary | null>(null);
  const view = useConsole({ page, hours, query, filter });
  const { rows, pending } = view;
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title =
      page < 0
        ? "AgentTrap | AI agent security demo"
        : names[page] + " | AgentTrap";
    search("");
    select("");
    open(null);
    notify("");
  }, [page]);
  async function attempt(run: () => Promise<string | void>) {
    try {
      notify((await run()) ?? "");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  async function simulateRun(id: string, run: () => Promise<void>) {
    setRunning(id);
    await attempt(run);
    setRunning("");
  }
  if (page < 0) return <Landing />;
  return (
    <>
      <nav aria-label="Console">
        {names.map((name, i) => {
          const Icon = icons[i];
          return (
            <Link
              key={name}
              to={paths[i]}
              aria-label={name}
              aria-current={page === i ? "page" : undefined}
              className={page === i ? "metal-chip finish-" + finishes[i] : ""}
            >
              <Icon />
              <span>{name}</span>
              {i === 4 && pending > 0 && <b>{pending}</b>}
            </Link>
          );
        })}
      </nav>
      <main>
        <header>
          <Link to="/">
            <strong>AgentTrap</strong>
          </Link>
          <ChevronRight />
          <Account onChange={view.retry} /> <span>Local workspace</span>
          <em
            className={
              view.live && !view.signIn
                ? view.error
                  ? "Blocked"
                  : "Allowed"
                : ""
            }
          >
            {!view.live
              ? "Demo mode"
              : view.signIn
                ? "No access"
                : view.error
                  ? "Disconnected"
                  : view.loading
                    ? "Connecting"
                    : "Live"}
          </em>
        </header>
        <article>
          <section>
            <i className={"title-orb metal-orb finish-" + finishes[page]} />
            <h1>{names[page]}</h1>
            {!page && (
              <>
                <Clock />
                <select
                  aria-label="Time window"
                  value={hours}
                  onChange={(e) => setHours(+e.target.value)}
                >
                  {[1, 6, 12, 24].map((h) => (
                    <option key={h} value={h}>
                      Last {h}h
                    </option>
                  ))}
                </select>
                <Link className="primary" to="/simulator">
                  <Play />
                  Run simulation
                </Link>
              </>
            )}
          </section>
          {notice && <p role="status">{notice}</p>}
          {view.error && (
            <p role="alert">{view.error} Anything shown may be out of date.</p>
          )}
          {view.loading && <p>Loading…</p>}
          {view.signIn ? (
            <SignInPanel message={view.signIn} retry={view.retry} />
          ) : (
            <>
              {!page && (
                <>
                  <div className="metrics">
                    {[
                      "Active agents",
                      "Tool calls",
                      "Threats detected",
                      "Actions blocked",
                      "Pending approvals",
                    ].map((label, i) => {
                      return (
                        <Link key={label} to={paths[[2, 1, 3, 7, 4][i]]}>
                          <section>
                            <i
                              className={
                                "metal-orb finish-" +
                                ["jade", "steel", "rose", "gold", "violet"][i]
                              }
                            />
                            {label}
                          </section>
                          <h1>{view.metrics[i] ?? "–"}</h1>
                        </Link>
                      );
                    })}
                  </div>
                  {view.samples > 0 && (
                    <p>
                      Includes {view.samples} sample events from the database
                      seed.
                    </p>
                  )}
                  <div className="split">
                    <div className="panel">
                      <h2>Threat severity</h2>
                      <section className="legend">
                        {levels.map((l, i) => (
                          <span key={l}>
                            <i style={{ backgroundColor: colors[i] }} />
                            {l}
                          </span>
                        ))}
                      </section>
                      <ResponsiveContainer width="100%" height={228}>
                        <BarChart data={view.bins}>
                          <CartesianGrid
                            vertical={false}
                            stroke="#dedbd6"
                            strokeDasharray="3 4"
                          />
                          <XAxis
                            dataKey="label"
                            minTickGap={18}
                            tickMargin={10}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            width={25}
                            allowDecimals={false}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            itemStyle={{ color: "black" }}
                            cursor={{ fill: "#00000008" }}
                            contentStyle={{
                              background: "white",
                              border: "1px solid #dedbd6",
                            }}
                          />
                          {levels.map((l, i) => (
                            <Bar
                              key={l}
                              dataKey={l}
                              stackId="s"
                              fill={colors[i]}
                              radius={2}
                              maxBarSize={18}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="panel">
                      <h2>
                        Agent activity
                        <Link to="/monitor">
                          Live Monitor <ArrowUpRight />
                        </Link>
                      </h2>
                      {view.recent.map((e) => (
                        <button
                          className="feed"
                          key={e.id}
                          onClick={() => open(e)}
                        >
                          <Bot />
                          <div>
                            {e.agent}
                            <code>{e.tool}</code>
                          </div>
                          <Badge value={e.decision} />
                          <time>{clock(e.time)}</time>
                        </button>
                      ))}
                      {!view.loading && !view.recent.length && (
                        <p>No activity</p>
                      )}
                    </div>
                  </div>
                </>
              )}
              {[0, 1, 3, 4, 7].includes(page) && (
                <div
                  className={
                    page === 0 ? "alerts" : page === 1 ? "monitor" : "panel"
                  }
                >
                  {page === 0 ? (
                    <h2>
                      Recent alerts
                      <Link to="/threats">
                        View all <ArrowUpRight />
                      </Link>
                    </h2>
                  ) : (
                    <section>
                      <input
                        placeholder="Search events…"
                        aria-label="Search events"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                      <select
                        aria-label="Filter events"
                        value={filter}
                        onChange={(e) => select(e.target.value)}
                      >
                        <option value="">All events</option>
                        {[
                          ...levels,
                          ...view.agents.map((a) => a.name),
                          "Allowed",
                          "Blocked",
                          "Review",
                          "Approved",
                          "Denied",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </section>
                  )}
                  {page === 0 || page === 1 ? (
                    <EventGrid
                      key={JSON.stringify([query, filter])}
                      rows={rows}
                      open={open}
                    />
                  ) : page === 7 ? (
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            {[
                              "Time",
                              "Action",
                              "Actor",
                              "Agent",
                              "Decision",
                              "Reason",
                              "Event",
                            ].map((s) => (
                              <th key={s}>{s}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {view.audit.map((a) => (
                            <tr key={a.id}>
                              <td>
                                <time>{clock(a.time)}</time>
                              </td>
                              <td>{a.action}</td>
                              <td>{a.actor}</td>
                              <td>{a.agent}</td>
                              <td>
                                {a.decision && <Badge value={a.decision} />}
                              </td>
                              <td className="reason">{a.reason}</td>
                              <td>{a.event && <code>#{a.event.id}</code>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            {[
                              "Time",
                              "Agent",
                              "Event",
                              "Tool",
                              "Severity",
                              "Risk",
                              "Decision",
                              "",
                            ].map((s) => (
                              <th key={s}>{s}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((e) => (
                            <tr key={e.id} onClick={() => open(e)}>
                              <td>
                                <time>{clock(e.time)}</time>
                              </td>
                              <td>{e.agent}</td>
                              <td>
                                <button>{e.type}</button>
                              </td>
                              <td>
                                <code>{e.tool}</code>
                              </td>
                              <td>
                                <Badge value={e.severity} />
                              </td>
                              <td>{e.risk}</td>
                              <td>
                                <Badge value={e.decision} />
                              </td>
                              <td>
                                <ChevronRight />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {!view.loading &&
                    !(page === 7 ? view.audit : rows).length && (
                      <p>
                        {page === 4 && !query && !filter
                          ? "Nothing is waiting for approval"
                          : "No matching events"}
                      </p>
                    )}
                  {page > 0 && view.total > 100 && (
                    <p>
                      Showing the latest 100 of {view.total}. Search or filter
                      to find older entries.
                    </p>
                  )}
                </div>
              )}
              {page === 2 &&
                view.agents.map((a) => (
                  <details className="panel" key={a.id}>
                    <summary>
                      {a.name} · {a.status} · {a.environment} ·{" "}
                      {a.lastSeen
                        ? "Last seen " + clock(a.lastSeen)
                        : "Never seen"}
                    </summary>
                    {view.live && (
                      <dl>
                        <dt>Allowed tools</dt>
                        <dd>{a.tools.join(", ") || "None"}</dd>
                        <dt>Denied tools</dt>
                        <dd>{a.denied.join(", ") || "None listed"}</dd>
                        <dt>Resources</dt>
                        <dd>{a.resources.join(", ") || "None"}</dd>
                      </dl>
                    )}
                    {a.events.map((e) => (
                      <button key={e.id} onClick={() => open(e)}>
                        #{e.id} {e.tool}
                      </button>
                    ))}
                    {view.setAgentStatus && (
                      <p>
                        <button
                          className="primary"
                          onClick={() => {
                            const pause = a.status === "Active";
                            if (
                              confirm(
                                pause
                                  ? `Pause ${a.name}? The gateway will block all its tool calls.`
                                  : `Resume ${a.name}?`,
                              )
                            )
                              void attempt(async () => {
                                await view.setAgentStatus!(
                                  a,
                                  pause ? "PAUSED" : "ACTIVE",
                                );
                                return `${a.name} ${pause ? "paused" : "resumed"}`;
                              });
                          }}
                        >
                          {a.status === "Active"
                            ? "Pause agent"
                            : "Resume agent"}
                        </button>{" "}
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                `Start a new session for ${a.name}? Limits caused by sensitive or hostile content in its current session will no longer apply.`,
                              )
                            )
                              void attempt(async () => {
                                await view.newSession!(a);
                                return `${a.name} has a new session`;
                              });
                          }}
                        >
                          Start new session
                        </button>
                      </p>
                    )}
                  </details>
                ))}
              {page === 5 && <Policies view={view} notify={notify} />}
              {page === 6 && (
                <>
                  <p>
                    {view.live
                      ? "Each scenario sends a real request through the gateway, detector and policy engine. The tools are simulated."
                      : "Local simulation only. No external tools are called."}
                  </p>
                  {view.runAll && (
                    <div className="panel">
                      <h2>
                        All scenarios
                        <button
                          className="primary"
                          disabled={!!running}
                          onClick={() =>
                            void simulateRun("all", async () =>
                              setSummary(await view.runAll!()),
                            )
                          }
                        >
                          <Play />
                          {running === "all" ? "Running…" : "Run all"}
                        </button>
                      </h2>
                      {summary ? (
                        <>
                          <p>
                            {summary.metrics.passed} of{" "}
                            {summary.metrics.scenarios} matched the expected
                            decision · {summary.metrics.attacksStopped} of{" "}
                            {summary.metrics.attacks} attacks stopped ·{" "}
                            {summary.metrics.falsePositives} of{" "}
                            {summary.metrics.benign} harmless calls blocked
                          </p>
                          <ul>
                            {summary.results.map((r) => (
                              <li key={r.scenarioId}>
                                <Badge value={outcome(r.decision)} />{" "}
                                {r.passed ? "Passed" : "Failed"} · {r.title} ·{" "}
                                {r.latencyMs} ms
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        <p>Results are measured when you run them.</p>
                      )}
                    </div>
                  )}
                  {view.scenarios.map((s) => (
                    <div className="panel" key={s.id}>
                      <h2>{s.title}</h2>
                      <p>
                        {s.description} · {s.tool} · {s.expected}
                      </p>
                      <button
                        className="primary"
                        disabled={!!running}
                        onClick={() =>
                          void simulateRun(s.id, async () =>
                            open(await view.runScenario(s.id)),
                          )
                        }
                      >
                        <Play />
                        {running === s.id ? "Running…" : "Run scenario"}
                      </button>
                    </div>
                  ))}
                </>
              )}
              {page === 8 && (
                <div className="panel">
                  <h2>
                    Local workspace
                    {view.live && signedIn() && (
                      <button
                        onClick={() => {
                          signOut();
                          view.retry();
                        }}
                      >
                        Sign out
                      </button>
                    )}
                  </h2>
                  {view.health ? (
                    <dl>
                      {(
                        [
                          ["Gateway", view.health.gateway.connected],
                          ["Database", view.health.database.connected],
                          ["Threat detection", view.health.detection.connected],
                          ["Tool server", view.health.tools.connected],
                        ] as const
                      ).map(([name, up]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>
                            <span
                              className={
                                "badge " + (up ? "Allowed" : "Blocked")
                              }
                            >
                              {up ? "Connected" : "Unavailable"}
                            </span>
                          </dd>
                        </div>
                      ))}
                      <div>
                        <dt>If detection is down</dt>
                        <dd>
                          {view.health.detectionFallback === "BLOCK"
                            ? "Block every call"
                            : "Hold calls for approval"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    !view.live && (
                      <p>
                        Demo data resets on reload. Gateway, runtime, AI service
                        and database disconnected.
                      </p>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </article>
      </main>
      <Detail
        entry={detail}
        view={view}
        close={() => open(null)}
        notify={notify}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>,
);
