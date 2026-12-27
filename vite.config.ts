import { defineConfig } from "vite";

// `npm run dev:live` sets VITE_API_URL=/api, which this forwards to the backend.
export default defineConfig({
  server: {
    proxy: {
      "/api": process.env.BACKEND_URL ?? "http://localhost:5050",
    },
  },
});
