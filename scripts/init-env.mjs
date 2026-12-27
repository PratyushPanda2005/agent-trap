// Creates the keys Docker Compose needs in .env. Existing values are kept.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = new URL("../.env", import.meta.url);
const current = existsSync(file) ? readFileSync(file, "utf8") : "";
const key = () => randomBytes(24).toString("hex");
const agents = ["research", "finance", "support", "code", "data", "report"];
const defaults = {
  API_KEY: key(),
  AGENT_KEYS: agents.map((name) => `${name}-agent=${key()}`).join(","),
};

const missing = Object.entries(defaults).filter(
  ([name]) => !new RegExp(`^${name}=.+`, "m").test(current),
);
if (missing.length) {
  const kept = current && !current.endsWith("\n") ? `${current}\n` : current;
  const added = missing.map(([name, value]) => `${name}=${value}\n`).join("");
  writeFileSync(file, kept + added, { mode: 0o600 });
  console.log(`Added ${missing.map(([name]) => name).join(" and ")} to .env`);
}
const clerk = /^CLERK_SECRET_KEY=.+/m.test(current);
const publishable = /^VITE_CLERK_PUBLISHABLE_KEY=.+/m.test(current);
if (clerk !== publishable) {
  console.error("Set both VITE_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env, or neither.");
  process.exit(1);
}
console.log(
  clerk
    ? "Sign in to http://localhost:8080 with Clerk"
    : "Sign in to http://localhost:8080 with the API_KEY value from .env",
);
