from app.main import create_app

# Entrypoint for `uv run fastapi dev|run` (see [tool.fastapi] in pyproject.toml).
# Kept apart from main.py so tests can import create_app without APP_ENCRYPTION_KEY set.
app = create_app()
