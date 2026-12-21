import sqlite3

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from app.config import Settings
from app.main import create_app
from app.models import Bookmark, User
from tests.conftest import PASSWORD, make_settings, signed_up


def test_docs_page_loads(client):
    assert client.get("/docs").status_code == 200


def test_settings_need_no_environment(monkeypatch):
    for name in ("DATABASE_URL", "MUSICBRAINZ_CONTACT", "APP_ENCRYPTION_KEY"):
        monkeypatch.delenv(name, raising=False)
    settings = Settings(_env_file=None)
    assert settings.database_url.startswith("sqlite") and settings.musicbrainz_contact == ""


def test_old_database_with_the_removed_key_column_still_works(tmp_path):
    path = tmp_path / "old.sqlite"
    with TestClient(create_app(make_settings(f"sqlite:///{path}"), frontend_dir=None)) as first:
        signed_up(first.app)
    with sqlite3.connect(path) as db:  # a database made before the Last.fm key was removed
        db.execute("ALTER TABLE users ADD COLUMN lastfm_key_enc BLOB")
        db.execute("UPDATE users SET lastfm_key_enc = x'abcd'")
    with TestClient(create_app(make_settings(f"sqlite:///{path}"), frontend_dir=None)) as second:
        response = second.post("/api/auth/login", json={"username": "alice", "password": PASSWORD})
        assert response.status_code == 200
        assert second.get("/api/me").json() == {"username": "alice"}


def test_tables_exist_and_unique_constraints_hold(app):
    assert {"users", "sessions", "bookmarks"} <= set(
        inspect(app.state.sessionmaker.kw["bind"]).get_table_names()
    )
    with app.state.sessionmaker() as db:
        db.add_all([User(username="a", username_key="a", password_hash="x")] * 1)
        db.commit()
        db.add(User(username="A", username_key="a", password_hash="x"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        row = dict(user_id=1, album_name="x", artist_name="y", album_key="x", artist_key="y")
        db.add(Bookmark(**row))
        db.commit()
        db.add(Bookmark(**row))
        with pytest.raises(IntegrityError):
            db.commit()


def test_fixtures_work(app, fake_musicbrainz):
    me = signed_up(app).get("/api/me")
    assert me.json() == {"username": "alice"}
    assert fake_musicbrainz.requests == []
