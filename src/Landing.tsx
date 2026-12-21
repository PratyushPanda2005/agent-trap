import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  ListChecks,
  ScrollText,
  Plus,
} from "lucide-react";
import { simulate } from "./demo";
import "./landing.css";

const features = [
  {
    icon: Activity,
    title: "Follow every call",
    text: "See which agent called a tool, when it happened, and how the policy responded.",
    link: "/monitor",
    action: "Explore Live Monitor",
  },
  {
    icon: ListChecks,
    title: "Review risky requests",
    text: "Check why an action needs approval. Leave a note and decide whether it should go ahead.",
    link: "/approvals",
    action: "Review the queue",
  },
  {
    icon: ScrollText,
    title: "Trace a decision",
    text: "Search by event ID, tool, or agent to find a decision and inspect the details behind it.",
    link: "/audit-logs",
    action: "Search audit logs",
  },
];
const faq = [
  [
    "Can I try it without an account?",
    "Yes. Open the dashboard to explore a sample workspace with agents, alerts, and requests ready for review.",
  ],
  [
    "Does the demo connect to my agents?",
    "No. All scenarios run locally with simulated tools and preset risk scores. The demo cannot access your files, send emails, or execute payments.",
  ],
  [
    "How are decisions made?",
    "The demo blocks scores of 80 and above. Scores from 60 to 79 go to a reviewer by default. Lower scores are allowed. You can adjust the review threshold in Policies for future simulation runs.",
  ],
  [
    "What happens to my changes?",
    "The console keeps your decisions and demo policy changes in memory. Reload the page to restore the sample workspace.",
  ],
];
function CTA() {
  return (
    <Link className="launch" to="/dashboard">
      Open dashboard <ArrowRight />
    </Link>
  );
}
function Brand() {
  return (
    <Link className="brand" to="/">
      AgentTrap
    </Link>
  );
}
export default function Landing() {
  const [sample, setSample] = useState(0);
  const event = simulate(sample, 0, 0);
  return (
    <div className="landing">
      <div className="topbar">
        <Brand />
        <a href="#product">Product</a>
        <a href="#demo">How it works</a>
        <a href="#faq">FAQ</a>
        <CTA />
      </div>
      <main>
        <div className="hero">
          <div>
            <h1>
              Keep your AI
              <br />
              agents in check.
            </h1>
            <p>
              See what your agents do, catch risky tool calls, and decide what
              gets through.
            </p>
            <div className="actions">
              <CTA />
              <a href="#demo">Try the demo</a>
            </div>
          </div>
          <img
            src="/inspector.svg"
            alt="A robot inspecting a suspicious document with a magnifying glass"
          />
        </div>
        <Link
          to="/dashboard"
          className="preview"
          aria-label="Explore the sample dashboard"
        >
          <img
            src="/console.png"
            alt="AgentTrap demo dashboard with threat severity and agent activity"
          />
        </Link>
        <div id="product" className="block">
          <h2>From first alert to final decision.</h2>
          <div className="features">
            {features.map(({ icon: Icon, title, text, action, link }) => (
              <Link key={link} to={link}>
                <Icon />
                <h3>{title}</h3>
                <p>{text}</p>
                <span>
                  {action} <ArrowUpRight />
                </span>
              </Link>
            ))}
          </div>
        </div>
        <div id="demo" className="block demo">
          <div>
            <h2>What gets through?</h2>
            <p>
              Choose a sample request to see how the default policy handles it.
            </p>
            {[
              "Read a suspicious page",
              "Submit a payment",
              "Search internal docs",
            ].map((label, i) => {
              const id = [0, 3, 4][i];
              return (
                <button
                  key={label}
                  aria-pressed={sample === id}
                  onClick={() => setSample(id)}
                >
                  {label}
                  <ArrowRight />
                </button>
              );
            })}
          </div>
          <div className="sample" aria-live="polite">
            <code>{event.tool}</code>
            <h3>{event.type}</h3>
            <p>{event.summary}</p>
            <div>
              Risk score <strong>{event.risk} / 100</strong>
            </div>
            <div>
              Decision{" "}
              <span className={"badge " + event.decision}>
                {event.decision}
              </span>
            </div>
            <Link to="/simulator">
              Open Attack Simulator <ArrowUpRight />
            </Link>
          </div>
        </div>
        <div id="faq" className="block">
          <h2>Common questions</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
        <div className="block closing">
          <h2>Take a look inside.</h2>
          <p>Explore the demo workspace. No sign-up required.</p>
          <CTA />
        </div>
      </main>
      <footer>
        <Brand />
        <a href="#product">Product</a>
        <a href="#demo">Demo</a>
        <a href="#faq">FAQ</a>
      </footer>
    </div>
  );
}
