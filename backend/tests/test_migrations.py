from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect, text

from app.db import upgrade
from app.models import Base


def columns(engine, table: str) -> set[str]:
    return {c["name"] for c in inspect(engine).get_columns(table)}


def test_fresh_database_matches_the_models():
    engine = create_engine("sqlite://")
    upgrade(engine)
    with engine.connect() as conn:
        # Fails when a model changes without a migration: run `alembic revision --autogenerate`.
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []


def test_database_from_before_alembic_keeps_its_data_and_gains_the_late_columns(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:  # the schema of the first release: no song, vote, tags...
        conn.execute(text(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR NOT NULL, "
            "username_key VARCHAR NOT NULL UNIQUE, password_hash VARCHAR NOT NULL, "
            "created_at DATETIME NOT NULL)"
        ))
        conn.execute(text(
            "CREATE TABLE bookmarks (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, "
            "album_name VARCHAR NOT NULL, artist_name VARCHAR NOT NULL, album_key VARCHAR NOT NULL, "
            "artist_key VARCHAR NOT NULL, cover_url VARCHAR, mbid VARCHAR, created_at DATETIME NOT NULL)"
        ))
        conn.execute(text(
            "INSERT INTO bookmarks VALUES "
            "(1, 1, 'The Wall', 'Pink Floyd', 'the wall', 'pink floyd', NULL, NULL, '2026-01-01')"
        ))
    upgrade(engine)
    upgrade(engine)  # running it again changes nothing
    assert {"song_name", "release_date", "vote", "pinned"} <= columns(engine, "bookmarks")
    assert {"tags", "liked"} <= columns(engine, "log_entries")
    with engine.connect() as conn:
        assert conn.execute(text("SELECT album_name, vote FROM bookmarks")).one() == ("The Wall", 0)
        assert conn.execute(text("SELECT version_num FROM alembic_version")).scalar() == "0003"
