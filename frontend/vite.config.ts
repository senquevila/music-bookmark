import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

// ponytail: one-line shim instead of @types/node; add that dep if the config needs more Node APIs.
declare const process: { env: Record<string, string | undefined> };

// Must match the port the backend runs on (README: `uv run fastapi dev --port 8005`; `make dev` sets BACKEND_PORT).
const BACKEND_URL = `http://localhost:${process.env.BACKEND_PORT ?? "8005"}`;

export default defineConfig({
  plugins: [reactRouter()],
  // Same origin from the browser's view, so the session cookie works with no CORS setup.
  // host: true = listen on all interfaces, so phones on the LAN (http://<mac-ip>:5173) and `tailscale serve`
  // (which proxies to 127.0.0.1) both reach it. IPs are always allowed; .ts.net names need allowedHosts.
  server: { host: true, allowedHosts: [".ts.net"], proxy: { "/api": BACKEND_URL } },
});
