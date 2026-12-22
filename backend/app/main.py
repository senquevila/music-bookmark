from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import inspect, text
from sqlalchemy.orm import sessionmaker

from app import deezer, musicbrainz, security
from app.config import Settings
from app.db import make_engine
from app.errors import ApiError, register_error_handlers
from app.models import Base
from app.routes import albums, auth, bookmarks

NEW_COLUMNS = {  # added after the tables were first created
    "bookmarks": {"song_name": "VARCHAR", "release_date": "VARCHAR", "vote": "INTEGER NOT NULL DEFAULT 0"},
    "log_entries": {"tags": "JSON NOT NULL DEFAULT '[]'", "liked": "BOOLEAN NOT NULL DEFAULT 0"},
}
DEFAULT_FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend" / "build" / "client"


def create_app(
    settings: Settings | None = None,
    musicbrainz_transport: httpx.AsyncBaseTransport | None = None,
    musicbrainz_limiter: musicbrainz.RateLimiter | None = None,
    deezer_transport: httpx.AsyncBaseTransport | None = None,
    frontend_dir: Path | None = DEFAULT_FRONTEND_DIR,
) -> FastAPI:
    settings = settings or Settings()
    engine = make_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Base.metadata.create_all(engine)  # no migrations for the MVP (plan §1)
        # ponytail: create_all never alters tables, so add late columns to older databases by hand.
        with engine.begin() as conn:
            for table, columns in NEW_COLUMNS.items():
                have = {c["name"] for c in inspect(conn).get_columns(table)}
                for column, ddl in columns.items():
                    if column not in have:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        app.state.musicbrainz = musicbrainz.MusicBrainz(  # one client for the app's life
            settings.musicbrainz_contact, musicbrainz_transport, musicbrainz_limiter
        )
        app.state.deezer = deezer.Deezer(deezer_transport)
        yield
        await app.state.deezer.aclose()
        await app.state.musicbrainz.aclose()
        engine.dispose()

    app = FastAPI(title="Music Bookmark", lifespan=lifespan)
    app.state.settings = settings
    app.state.sessionmaker = sessionmaker(engine, expire_on_commit=False)
    app.state.throttle = security.LoginThrottle()
    register_error_handlers(app)

    @app.exception_handler(musicbrainz.MusicbrainzUnavailable)
    async def unavailable(_: Request, __: musicbrainz.MusicbrainzUnavailable):
        return JSONResponse(
            {"code": "musicbrainz_unavailable", "message": "MusicBrainz isn't responding. Try again soon."},
            status_code=502,
        )

    @app.exception_handler(musicbrainz.AlbumNotFound)
    async def not_found(_: Request, __: musicbrainz.AlbumNotFound):
        return JSONResponse({"code": "album_not_found", "message": "Album not found."}, status_code=404)

    api = APIRouter(prefix="/api", dependencies=[Depends(security.require_json)])
    for router in (auth.router, albums.router, bookmarks.router, bookmarks.diary):
        api.include_router(router)
    app.include_router(api)

    if frontend_dir is not None:
        _serve_frontend(app, frontend_dir)
    return app


def _serve_frontend(app: FastAPI, root: Path) -> None:
    """Serve the built SPA; unknown non-API paths get index.html so client routes work."""

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/") or path == "api" or not root.is_dir():
            raise ApiError(404, "not_found", "Not found.")
        target = (root / path).resolve()
        if target.is_file() and target.is_relative_to(root.resolve()):
            return FileResponse(target)
        return FileResponse(root / "index.html")
