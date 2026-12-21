# AgentTrap

React, Vite and TypeScript console for the [frontend PRD](docs/AgentTrap_Frontend_PRD.pdf). Use Node 24+ and npm.

- Install with `npm ci` and start with `npm run dev`.
- Run `npm test` for demo logic and `npm run build` for type checking and production assets. Serve dist with an SPA fallback to index.html or use `npm run preview`.
- Open Attack Simulator and run High-risk tool call. Close the event, open Approvals, submit a decision and find the event ID in Audit Logs.

All entries, risk scores and decisions come from local fixtures in src/demo.ts. Changes reset on refresh. Audit rows show the latest decision only. No tools execute and no credentials are required. Replace fixture reads and mutations with typed API calls once the PRD section 9 contracts are confirmed.
