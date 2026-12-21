import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the React Router plugin isn't needed (or wanted) in tests.
export default defineConfig({
  test: { environment: "jsdom", setupFiles: ["./test/setup.ts"], restoreMocks: true, unstubGlobals: true },
});
