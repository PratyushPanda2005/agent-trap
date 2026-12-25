FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY tsconfig.json ./
COPY src ./src

RUN npm install typescript @types/node @types/express --no-save \
  && npm run build \
  && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=5002
ENV MCP_TRANSPORT=http

EXPOSE 5002

CMD ["node", "dist/index.js", "--http"]

