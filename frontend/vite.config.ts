import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

// Must match the port the backend runs on (README: `uv run fastapi dev --port 8005`).
const BACKEND_URL = "http://localhost:8005";

export default defineConfig({
  plugins: [reactRouter()],
  // Same origin from the browser's view, so the session cookie works with no CORS setup.
  server: { proxy: { "/api": BACKEND_URL } },
});
