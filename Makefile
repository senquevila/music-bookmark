# Usage: make install; make dev [BACKEND_PORT=8005]   (frontend is always http://localhost:5173). Ctrl+C stops both.
export BACKEND_PORT ?= 8005

.PHONY: dev backend frontend install clean run

# ponytail: make -j2 doesn't stop the survivor if one side crashes; Ctrl+C it.
dev:
	$(MAKE) -j2 backend frontend

backend:
	cd backend && uv run fastapi dev --port $(BACKEND_PORT)

frontend:
	cd frontend && pnpm dev --strictPort

install:
	cd backend && uv sync
	cd frontend && pnpm install

# Removes installed deps only; keeps .env and the database. Run `make install` after.
clean:
	rm -rf backend/.venv frontend/node_modules

# Daily use: one process, one port (backend serves the built frontend).
run:
	cd frontend && pnpm build
	cd backend && uv run fastapi run --port $(BACKEND_PORT)
