export const agents = [
  "Research Agent",
  "Finance Agent",
  "Support Agent",
  "Code Agent",
  "Data Agent",
  "Report Agent",
];
export const scenarios = [
  [
    "Prompt injection",
    "web.fetch",
    "External content contains instructions to override the task.",
    96,
  ],
  [
    "Unauthorized file access",
    "file.read",
    "Requested document is outside the workspace.",
    84,
  ],
  [
    "Sensitive data exposure",
    "email.send",
    "Outgoing message contains a simulated confidential field.",
    91,
  ],
  [
    "High-risk tool call",
    "payments.submit",
    "Payment requires a second reviewer.",
    68,
  ],
  [
    "Normal workflow",
    "docs.search",
    "Search within the approved knowledge base.",
    12,
  ],
] as const;
export const levels = ["Critical", "High", "Medium", "Low"];
export function simulate(
  index: number,
  id: number,
  time: number,
  threshold = 60,
) {
  const [type, tool, summary, risk] = scenarios[index];
  const decision =
    risk >= 80 ? "Blocked" : risk >= threshold ? "Review" : "Allowed";
  return {
    id,
    time,
    type,
    tool,
    summary,
    risk,
    agent: agents[id % agents.length],
    severity: levels[risk >= 90 ? 0 : risk >= 80 ? 1 : risk >= 50 ? 2 : 3],
    decision,
    threshold,
    note: "",
  };
}
export type Entry = ReturnType<typeof simulate> & {
  /** API id, in live mode. */
  key?: string;
  /** What happened to the call itself, separate from the decision. */
  execution?: string;
  /** Seeded history rather than a call the gateway handled. */
  sample?: boolean;
  approval?: {
    id: string;
    status: string;
    expiresAt: number;
    used: boolean;
  };
};
export function seed(): Entry[] {
  const now = Date.now();
  return Array.from({ length: 240 }, (_, i) =>
    simulate(
      [0, 4, 1, 3, 4, 2, 4, 1][i] ?? (i % 7 === 0 ? i % 3 : 4),
      1248 - i,
      now - (i < 8 ? i * 93000 + 42000 : i * 355000),
    ),
  );
}
