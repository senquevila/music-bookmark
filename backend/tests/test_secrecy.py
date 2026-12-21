import logging

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import User
from tests.conftest import PASSWORD, signed_up
from tests.test_musicbrainz import MBID, SEARCH_PAYLOAD, info_handler


def test_password_never_appears_in_responses_or_logs(app, fake_musicbrainz, caplog):
    logging.getLogger().setLevel(logging.DEBUG)
    caplog.set_level(logging.DEBUG)
    client = signed_up(app)
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    responses = [
        client.get("/api/me"),
        client.get("/api/albums/search", params={"q": "wall"}),
        client.post("/api/bookmarks", json={"album_name": "A", "artist_name": "B"}),
        client.get("/api/bookmarks"),
    ]
    fake_musicbrainz.reply_with(info_handler({"releases": []}))
    responses.append(client.get(f"/api/albums/{MBID}"))
    fake_musicbrainz.fail(httpx.ReadTimeout("timeout"))
    responses.append(client.get("/api/albums/search", params={"q": "wall"}))
    responses += [
        TestClient(app).post("/api/auth/login", json={"username": "alice", "password": PASSWORD + "x"}),
        TestClient(app).post("/api/auth/signup", json={"username": "bob", "password": PASSWORD[:8]}),
        TestClient(app).post("/api/auth/signup", json={"username": "alice", "password": PASSWORD}),
        client.post("/api/auth/logout"),
    ]

    assert {r.status_code for r in responses} >= {200, 201, 204, 401, 409, 422, 502}
    for response in responses:
        assert PASSWORD not in response.text + str(dict(response.headers))
        assert PASSWORD[:8] not in response.text  # validation errors never echo the input
    logs = "\n".join(f"{r.getMessage()} {r.exc_text or ''}" for r in caplog.records)
    assert PASSWORD not in logs and PASSWORD[:8] not in logs


def test_password_is_stored_only_as_argon2id(app):
    signed_up(app)
    with app.state.sessionmaker() as db:
        assert db.scalar(select(User.password_hash)).startswith("$argon2id$")
