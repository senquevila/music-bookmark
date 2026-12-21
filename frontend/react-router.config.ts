import type { Config } from "@react-router/dev/config";

// SPA mode: builds to static files so FastAPI stays the only server (plan §1).
export default { ssr: false } satisfies Config;
