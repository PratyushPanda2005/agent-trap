import Landing from "./Landing";
import { useState, useEffect, useRef } from "react";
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
  X,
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
import { agents, scenarios, simulate, seed, levels, type Entry } from "./demo";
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
const clock = (time: number) => new Date(time).toTimeString().slice(0, 8);
function Badge({ value }: { value: string }) {
  return <span className={"badge " + value}>● &nbsp;{value}</span>;
}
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
  const [events, setEvents] = useState<Entry[]>(seed),
    [threshold, setThreshold] = useState(60),
    [detail, open] = useState<Entry | null>(null),
    [hours, setHours] = useState(24),
    [query, search] = useState(""),
    [filter, select] = useState(""),
    [notice, notify] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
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
  useEffect(() => {
    if (detail) dialog.current?.showModal();
    else dialog.current?.close();
  }, [detail]);
  const now = Date.now(),
    windowMs = hours * 3600000;
  const recent = events.filter((e) => now - e.time < windowMs);
  const threats = recent.filter((e) => e.risk >= 50);
  const pending = events.filter((e) => e.decision === "Review");
  const bins = Array.from({ length: 24 }, (_, i) => {
    const start = now - windowMs + (i * windowMs) / 24;
    const rows = threats.filter(
      (e) => e.time >= start && e.time < start + windowMs / 24,
    );
    return {
      label: clock(start).slice(0, 5),
      ...Object.fromEntries(
        levels.map((l) => [l, rows.filter((e) => e.severity === l).length]),
      ),
    };
  });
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
  function decide(decision: string) {
    if (
      !detail ||
      !pending.includes(detail) ||
      (decision === "Approved" && !confirm("Approve this simulated action?"))
    )
      return;
    const note = String(
      new FormData(document.querySelector("dialog form")!).get("note"),
    );
    setEvents(events.map((e) => (e === detail ? { ...e, note, decision } : e)));
    notify("Request #" + detail.id + " · " + decision);
    open(null);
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
              {i === 4 && pending.length > 0 && <b>{pending.length}</b>}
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
          <div className="metal-chip avatar">AT</div>{" "}
          <span>Local workspace</span>
          <em>Demo mode</em>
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
                      <h1>
                        {
                          [
                            new Set(recent.map((e) => e.agent)).size,
                            recent.length,
                            threats.length,
                            recent.filter((e) => e.decision === "Blocked")
                              .length,
                            pending.length,
                          ][i]
                        }
                      </h1>
                    </Link>
                  );
                })}
              </div>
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
                    <BarChart data={bins}>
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
                  {recent.slice(0, 5).map((e) => (
                    <button className="feed" key={e.id} onClick={() => open(e)}>
                      <Bot />
                      <div>
                        {e.agent}
                        <code>{e.tool}</code>
                      </div>
                      <Badge value={e.decision} />
                      <time>{clock(e.time)}</time>
                    </button>
                  ))}
                  {!recent.length && <p>No activity</p>}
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
                      ...agents,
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
              {!rows.length && <p>No matching events</p>}
            </div>
          )}
          {page === 2 &&
            agents.map((a) => {
              const list = events.filter((e) => e.agent === a);
              return (
                <details className="panel" key={a}>
                  <summary>
                    {a} · Sandbox · Last seen {clock(list[0].time)}
                  </summary>
                  {list.slice(0, 6).map((e) => (
                    <button key={e.id} onClick={() => open(e)}>
                      #{e.id} {e.tool}
                    </button>
                  ))}
                </details>
              );
            })}
          {page === 5 && (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                setThreshold(Number(new FormData(e.currentTarget).get("risk")));
                notify("Saved for future demo runs");
              }}
            >
              <h2>Demo risk policy</h2>
              <p>
                Block scores of 80 and above. Request review from {threshold} to
                79. Allow lower scores.
              </p>
              <label>
                Review threshold{" "}
                <input
                  name="risk"
                  type="number"
                  required
                  min="1"
                  max="79"
                  defaultValue={threshold}
                />
              </label>{" "}
              <button className="primary">Save policy</button>
            </form>
          )}
          {page === 6 && (
            <>
              <p>Local simulation only. No external tools are called.</p>
              {scenarios.map(([name, tool, summary, risk], i) => (
                <div className="panel" key={name}>
                  <h2>{name}</h2>
                  <p>
                    {summary} · {tool} · Risk {risk}
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      const e = simulate(
                        i,
                        events[0].id + 1,
                        Date.now(),
                        threshold,
                      );
                      setEvents([e, ...events]);
                      open(e);
                    }}
                  >
                    <Play />
                    Run scenario
                  </button>
                </div>
              ))}
            </>
          )}
          {page === 8 && (
            <div className="panel">
              <h2>Local workspace</h2>
              <p>
                Demo data resets on reload. Gateway, runtime, AI service and
                database disconnected.
              </p>
            </div>
          )}
        </article>
      </main>
      <dialog ref={dialog} onClose={() => open(null)}>
        {detail && (
          <form onSubmit={(event) => event.preventDefault()}>
            <h2>
              Demo event #{detail.id}
              <button
                type="button"
                aria-label="Close"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </h2>
            <h1>{detail.type}</h1>
            <p>
              {detail.agent} · {detail.tool} · {clock(detail.time)}
            </p>
            <Badge value={detail.decision} /> Risk {detail.risk}/100
            <p>{detail.summary}</p>
            <p>
              Policy at request time · Review from {detail.threshold}, block
              from 80.
            </p>
            {detail.note && <p>Reviewer note · {detail.note}</p>}
            {detail.decision === "Review" && (
              <>
                <input
                  name="note"
                  placeholder="Reviewer note"
                  maxLength={300}
                />
                <button type="button" onClick={() => decide("Denied")}>
                  Deny
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => decide("Approved")}
                >
                  Approve
                </button>
              </>
            )}
            <p>
              <Link to="/audit-logs" onClick={() => open(null)}>
                View audit logs →
              </Link>
            </p>
          </form>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
