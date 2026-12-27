# Build from the repository root: the backend includes the policy module.
FROM node:24-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY policy/package.json policy/package-lock.json policy/tsconfig.json ./policy/
COPY policy/src ./policy/src
RUN cd policy && npm ci && npm run build

COPY backend/package.json backend/package-lock.json ./backend/
COPY backend/prisma ./backend/prisma
RUN cd backend && npm ci && npx prisma generate

COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
WORKDIR /app/backend
RUN npm run build

ENV NODE_ENV=production HOST=0.0.0.0 PORT=5050
USER node
EXPOSE 5050
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:5050/api/health/db').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/server.js"]
