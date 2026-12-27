import { useState } from "react";
import { signIn } from "./api";

export function SignIn({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  const [key, setKey] = useState("");
  return (
    <form
      className="panel sign-in"
      onSubmit={(e) => {
        e.preventDefault();
        signIn(key.trim());
        setKey("");
        retry();
      }}
    >
      <h2>Sign in</h2>
      <p role="status">{message}</p>
      <label htmlFor="console-key">Console key</label>
      <input
        id="console-key"
        type="password"
        autoComplete="current-password"
        required
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <p>
        It is the API_KEY value in the .env file on the machine running
        AgentTrap.
      </p>
      <button className="primary">Sign in</button>
    </form>
  );
}
