import { useEffect, useState } from "react";
import type { PolicyRow, View } from "./useConsole";

const presets = [
  ["Strict", 40, 70],
  ["Balanced", 60, 80],
] as const;

export function Policies({
  view,
  notify,
}: {
  view: View;
  notify: (message: string) => void;
}) {
  return view.policies.map((policy) => (
    <PolicyForm key={policy.id} policy={policy} view={view} notify={notify} />
  ));
}

function PolicyForm({
  policy,
  view,
  notify,
}: {
  policy: PolicyRow;
  view: View;
  notify: (message: string) => void;
}) {
  const [review, setReview] = useState(policy.review);
  const [block, setBlock] = useState(policy.block);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setReview(policy.review);
    setBlock(policy.block);
  }, [policy.review, policy.block]);
  const changed = review !== policy.review || block !== policy.block;

  async function save() {
    if (
      view.live &&
      !confirm(`Change enforcement for ${policy.scope.toLowerCase()}?`)
    )
      return;
    setBusy(true);
    setError("");
    try {
      await view.savePolicy(policy, review, block);
      notify(
        view.live
          ? `${policy.name} saved. It applies to the next call.`
          : "Saved for future demo runs",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2>
        {policy.name}
        <span className={"badge " + (policy.active ? "Allowed" : "Low")}>
          {policy.active ? "Enabled" : "Disabled"}
        </span>
      </h2>
      <p>
        {policy.scope}. Block risk scores of {policy.block} and above. Hold{" "}
        {policy.review} to {policy.block - 1} for review. Lower scores pass if
        the agent has permission.
      </p>
      <label>
        Review from{" "}
        <input
          type="number"
          required
          min="1"
          max={block - 1}
          value={review}
          onChange={(e) => setReview(+e.target.value)}
        />
      </label>{" "}
      <label>
        Block from{" "}
        <input
          type="number"
          required
          min="2"
          max="100"
          disabled={!view.live}
          value={block}
          onChange={(e) => setBlock(+e.target.value)}
        />
      </label>
      {view.live &&
        presets.map(([name, r, b]) => (
          <button
            type="button"
            key={name}
            onClick={() => {
              setReview(r);
              setBlock(b);
            }}
          >
            {name} {r}/{b}
          </button>
        ))}
      <button className="primary" disabled={busy || !changed}>
        Save policy
      </button>
      {changed && <p>Unsaved changes</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
