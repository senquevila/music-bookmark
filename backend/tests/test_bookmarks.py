from datetime import timedelta

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.main import create_app
from app.models import Bookmark, utcnow
from tests.conftest import make_settings, signed_up

WALL = {"album_name": "The Wall", "artist_name": "Pink Floyd", "cover_url": "https://i/w.png", "mbid": "m1"}


def add(client, **body):
    return client.post("/api/bookmarks", json={**WALL, **body})


def count(app) -> int:
    with app.state.sessionmaker() as db:
        return db.scalar(select(func.count()).select_from(Bookmark))


def test_create_returns_every_snapshot_field(app):
    response = add(signed_up(app))
    assert response.status_code == 201
    body = response.json()
    assert {k: body[k] for k in WALL} == WALL
    assert body["id"] and body["created_at"]


def test_duplicate_ignoring_case_and_spaces_returns_existing(app):
    client = signed_up(app)
    first = add(client).json()
    again = add(client, album_name=" the wall ", artist_name="pink floyd")
    assert again.status_code == 200 and again.json()["id"] == first["id"]
    assert count(app) == 1


def test_two_users_can_bookmark_the_same_album(app):
    add(signed_up(app, "alice"))
    assert add(signed_up(app, "bob")).status_code == 201


def test_http_cover_url_is_rejected(app):
    assert add(signed_up(app), cover_url="http://i/w.png").status_code == 422


def test_cover_and_mbid_are_optional(app):
    response = signed_up(app).post("/api/bookmarks", json={"album_name": "A", "artist_name": "B"})
    assert response.status_code == 201
    assert response.json()["cover_url"] is None and response.json()["mbid"] is None


def test_list_is_newest_first(app):
    client = signed_up(app)
    for name in ("one", "two", "three"):
        add(client, album_name=name)
    with app.state.sessionmaker() as db:  # make the order independent of clock resolution
        for i, row in enumerate(db.scalars(select(Bookmark).order_by(Bookmark.id))):
            row.created_at = utcnow() - timedelta(days=10 - i)
        db.commit()
    assert [b["album_name"] for b in client.get("/api/bookmarks").json()] == ["three", "two", "one"]


def test_list_and_delete_work_without_musicbrainz(app, fake_musicbrainz):
    client = signed_up(app)  # no key saved
    fake_musicbrainz.fail(httpx.ConnectError("down"))
    bookmark_id = add(client).json()["id"]
    assert len(client.get("/api/bookmarks").json()) == 1
    assert client.delete(f"/api/bookmarks/{bookmark_id}").status_code == 204
    assert client.get("/api/bookmarks").json() == []
    assert fake_musicbrainz.requests == []


def test_users_cannot_see_or_delete_each_others_bookmarks(app):
    alice, bob = signed_up(app, "alice"), signed_up(app, "bob")
    alices_id = add(alice).json()["id"]
    assert bob.get("/api/bookmarks").json() == []
    assert bob.delete(f"/api/bookmarks/{alices_id}").status_code == 404
    assert [b["id"] for b in alice.get("/api/bookmarks").json()] == [alices_id]


def test_bookmarks_survive_a_restart(tmp_path):
    settings = make_settings(f"sqlite:///{tmp_path / 'db.sqlite'}")
    with TestClient(create_app(settings, frontend_dir=None)) as first:
        first.post("/api/auth/signup", json={"username": "alice", "password": "correct horse battery"})
        keep = add(first, album_name="Keep").json()["id"]
        gone = add(first, album_name="Gone").json()["id"]
        first.delete(f"/api/bookmarks/{gone}")
        cookie = first.cookies["session"]
    with TestClient(create_app(settings, frontend_dir=None)) as second:
        second.cookies.set("session", cookie, path="/api")
        assert [b["id"] for b in second.get("/api/bookmarks").json()] == [keep]


def test_song_and_its_album_are_separate_bookmarks_and_dedupe_on_their_own(app):
    client = signed_up(app)
    album = add(client).json()
    song = add(client, song_name="Comfortably Numb", release_date="1979").json()
    again = add(client, song_name=" comfortably numb ")
    assert song["id"] != album["id"] and song["song_name"] == "Comfortably Numb"
    assert song["release_date"] == "1979" and album["song_name"] is None
    assert again.status_code == 200 and again.json()["id"] == song["id"]
    assert count(app) == 2


def test_vote_is_saved_cleared_validated_and_private(app):
    client = signed_up(app)
    bid = add(client).json()["id"]
    assert add(client).json()["vote"] == 0
    assert client.put(f"/api/bookmarks/{bid}/vote", json={"vote": 4}).json()["vote"] == 4
    assert client.get("/api/bookmarks").json()[0]["vote"] == 4
    assert client.put(f"/api/bookmarks/{bid}/vote", json={"vote": 0}).json()["vote"] == 0
    assert client.put(f"/api/bookmarks/{bid}/vote", json={"vote": 6}).status_code == 422
    assert signed_up(app, "bob").put(f"/api/bookmarks/{bid}/vote", json={"vote": 4}).status_code == 404


def test_pinned_bookmarks_come_first_and_are_private(app):
    client = signed_up(app)
    old = add(client).json()["id"]
    add(client, album_name="Animals")  # newer, so it would be first unpinned
    assert client.put(f"/api/bookmarks/{old}/pin", json={"pinned": True}).json()["pinned"] is True
    assert [b["id"] for b in client.get("/api/bookmarks").json()][0] == old
    assert client.put(f"/api/bookmarks/{old}/pin", json={"pinned": False}).json()["pinned"] is False
    assert client.get("/api/bookmarks").json()[0]["album_name"] == "Animals"
    assert signed_up(app, "bob").put(f"/api/bookmarks/{old}/pin", json={"pinned": True}).status_code == 404
