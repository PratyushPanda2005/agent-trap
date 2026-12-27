# The dashboard, served by nginx, which forwards /api to the backend.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
# Public by design: it only identifies the Clerk application.
ARG VITE_CLERK_PUBLISHABLE_KEY=""
RUN VITE_API_URL=/api VITE_CLERK_PUBLISHABLE_KEY="$VITE_CLERK_PUBLISHABLE_KEY" npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --retries=6 CMD ["wget", "-qO", "/dev/null", "http://127.0.0.1/"]
