# Usage: make install; make run [BACKEND_PORT=8005]   (frontend is always http://localhost:5173). Ctrl+C stops both.
export BACKEND_PORT ?= 8005

.PHONY: fetch run run-backend run-frontend install install-backend install-frontend clean clean-backend clean-frontend serve tailscale

# ponytail: make -j2 doesn't stop the survivor if one side crashes; Ctrl+C it.
run:
	$(MAKE) -j2 run-backend run-frontend

run-backend:
	cd backend && uv run fastapi dev --port $(BACKEND_PORT)

run-frontend:
	cd frontend && pnpm dev --strictPort

# ponytail: `|| true` also swallows fetch errors (offline etc.) so install never blocks on the network.
fetch:
	git remote | grep -q . && git fetch --all --prune || true

install: fetch install-backend install-frontend

install-backend:
	cd backend && uv sync

install-frontend:
	cd frontend && pnpm install

# Removes installed deps and build output only; keeps .env and the database. Run `make install` after.
clean: clean-backend clean-frontend

clean-backend:
	rm -rf backend/.venv
	find backend -name __pycache__ -type d -prune -exec rm -rf {} +

clean-frontend:
	rm -rf frontend/node_modules frontend/dist

# Daily use: one process, one port (backend serves the built frontend).
serve:
	cd frontend && pnpm build
	cd backend && uv run fastapi run --port $(BACKEND_PORT)

# Exposes the port on your tailnet over HTTPS and prints the https://<machine>.<tailnet>.ts.net link.
tailscale:
	tailscale serve --bg $(BACKEND_PORT)
