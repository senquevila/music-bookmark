#!/usr/bin/env bash
# Run backend and frontend together. Ctrl+C stops both; if either one dies, the other is stopped too.
# Usage: ./dev.sh [backend_port]   (default 8005; frontend is always http://localhost:5173)
set -euo pipefail
cd "$(dirname "$0")"

export BACKEND_PORT="${1:-8005}"

trap 'kill 0' EXIT

(cd backend && uv run fastapi dev --port "$BACKEND_PORT") &
BACKEND=$!
(cd frontend && pnpm dev --strictPort) &
FRONTEND=$!

# ponytail: 1s polling because macOS bash 3.2 has no `wait -n`.
while kill -0 "$BACKEND" 2>/dev/null && kill -0 "$FRONTEND" 2>/dev/null; do sleep 1; done
kill -0 "$BACKEND" 2>/dev/null || echo "dev.sh: backend exited, stopping frontend" >&2
kill -0 "$FRONTEND" 2>/dev/null || echo "dev.sh: frontend exited, stopping backend" >&2
