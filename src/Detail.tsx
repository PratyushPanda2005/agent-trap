import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { toEntry, type ApiEventDetail } from "./api";
import { Badge } from "./Badge";
import type { Entry } from "./demo";
import { clock, loadEvent, toAudit, type View } from "./useConsole";

export function Detail({
  entry,
  view,
  close,
  notify,
}: {
  entry: Entry | null;
  view: View;
  close: () => void;
  notify: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [event, setEvent] = useState<ApiEventDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const key = entry?.key;

  useEffect(() => {
    if (entry) dialog.current?.showModal();
    else dialog.current?.close();
    setEvent(null);
    setError("");
    setNote("");
    if (!key) return;
    let current = true;
    loadEvent(key).then(
      (loaded) => current && setEvent(loaded),
      (e: Error) => current && setError(e.message),
    );
    return () => {
      current = false;
    };
  }, [entry]);

  const shown = event ? toEntry(event) : entry;
  const analysis = event?.toolCall?.threatAnalysis;
  const output = event?.toolCall?.executionResult?.outputInspection;
  const indicators = [
    ...(analysis?.detectedData?.indicators ?? []),
    ...(output?.indicators ?? []),
  ];
  const content = event?.toolCall?.executionResult?.content;
  const expired = !!shown?.approval && shown.approval.expiresAt < Date.now();
  // Live rows wait for the full record, so nobody approves what they cannot see.
  const canDecide =
    shown?.decision === "Review" &&
    (!view.live ||
      (!!event && shown.approval?.status === "PENDING" && !expired));
  const canRun =
    !!event &&
    shown?.approval?.status === "APPROVED" &&
    !shown.approval.used &&
    !expired;

  async function submit(run: () => Promise<string>, stayOpen = false) {
    setBusy(true);
    setError("");
    try {
      notify(await run());
      if (stayOpen && key) setEvent(await loadEvent(key));
      else close();
    } catch (e) {
      setError((e as Error).message);
      if (key) setEvent(await loadEvent(key).catch(() => event));
    } finally {
      setBusy(false);
    }
  }
  const decide = (decision: string) => {
    if (!entry || !shown) return;
    if (
      decision === "Approved" &&
      !confirm(
        view.live
          ? `Approve this exact ${shown.tool} call from ${shown.agent}?`
          : "Approve this simulated action?",
      )
    )
      return;
    void submit(
      async () => {
        await view.decide(shown, decision, note);
        return `Request #${shown.id} · ${decision}`;
      },
      view.live && decision === "Approved",
    );
  };

  return (
    <dialog ref={dialog} onClose={close}>
      {shown && (
        <form onSubmit={(e) => e.preventDefault()}>
          <h2>
            {view.live ? "Event" : "Demo event"} #{shown.id}
            <button type="button" aria-label="Close" onClick={close}>
              <X />
            </button>
          </h2>
          <h1>{shown.type}</h1>
          <p>
            {shown.agent} · {shown.tool} · {clock(shown.time)}
            {shown.sample && " · Sample data"}
          </p>
          <Badge value={shown.decision} /> Risk {shown.risk}/100
          <p>{shown.summary}</p>
          {view.live && key && !event && !error && <p>Loading evidence…</p>}
          {event ? (
            <>
              <dl>
                <dt>Request check</dt>
                <dd>{analysis?.explanation ?? "No analysis recorded"}</dd>
                {output && (
                  <>
                    <dt>Output check</dt>
                    <dd>{output.explanation ?? "Output was not inspected"}</dd>
                  </>
                )}
                <dt>Policy</dt>
                <dd>
                  {event.matchedRule?.replaceAll("_", " ") ?? "Risk threshold"}
                  {event.policy &&
                    ` · ${event.policy.name} (now ${event.policy.reviewThreshold}/${event.policy.blockThreshold})`}
                </dd>
                <dt>Execution</dt>
                <dd>{shown.execution}</dd>
              </dl>
              {indicators.length > 0 && (
                <>
                  <h3>Evidence</h3>
                  <ul>
                    {indicators.map((item) => (
                      <li key={item.rule + item.source}>
                        {item.rule.replaceAll("_", " ")} in{" "}
                        {item.source.replaceAll("_", " ")}
                        <code>{item.excerpt}</code>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <h3>Request</h3>
              <pre>{JSON.stringify(event.toolCall?.arguments, null, 2)}</pre>
              {!!content && (
                <details>
                  <summary>Tool output</summary>
                  <pre>{JSON.stringify(content, null, 2)}</pre>
                </details>
              )}
              <h3>History</h3>
              <ul>
                {event.auditLogs
                  .map(toAudit)
                  .reverse()
                  .map((log) => (
                    <li key={log.id}>
                      <time>{clock(log.time)}</time> {log.action} · {log.actor}
                    </li>
                  ))}
              </ul>
            </>
          ) : (
            !view.live && (
              <p>
                Policy at request time · Review from {shown.threshold}, block
                from 80.
              </p>
            )
          )}
          {shown.note && <p>Reviewer note · {shown.note}</p>}
          {error && <p role="alert">{error}</p>}
          {canDecide && (
            <>
              {shown.approval && (
                <p>Expires at {clock(shown.approval.expiresAt)}</p>
              )}
              <input
                aria-label="Reviewer note"
                placeholder="Reviewer note"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => decide("Denied")}
              >
                Deny
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => decide("Approved")}
              >
                Approve
              </button>
            </>
          )}
          {canRun && view.execute && (
            <>
              <p>
                Approved but not run yet. It can run once, before{" "}
                {clock(shown.approval!.expiresAt)}.
              </p>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() =>
                  void submit(
                    async () =>
                      `Request #${shown.id} · ${await view.execute!(shown)}`,
                    true,
                  )
                }
              >
                Run approved call
              </button>
            </>
          )}
          <p>
            <Link to="/audit-logs" onClick={close}>
              View audit logs →
            </Link>
          </p>
        </form>
      )}
    </dialog>
  );
}
