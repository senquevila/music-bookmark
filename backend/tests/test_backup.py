from tests.conftest import signed_up

BOOKMARK = {"album_name": "The Wall", "artist_name": "Pink Floyd"}


def test_backup_round_trip_replaces_only_my_data(app):
    alice, bob = signed_up(app), signed_up(app, "bob")
    bob.post("/api/bookmarks", json={"album_name": "Other", "artist_name": "Someone"})
    saved = alice.post("/api/bookmarks", json=BOOKMARK).json()
    alice.post(f"/api/bookmarks/{saved['id']}/log", json={"logged_on": "2020-01-02", "tags": ["rock"], "liked": True})
    backup = alice.get("/api/backup").json()
    assert [b["album_name"] for b in backup["bookmarks"]] == ["The Wall"] and len(backup["diary"]) == 1

    alice.delete(f"/api/bookmarks/{saved['id']}")
    assert alice.get("/api/bookmarks").json() == []
    assert alice.put("/api/backup", json=backup).status_code == 204
    assert [b["album_name"] for b in alice.get("/api/bookmarks").json()] == ["The Wall"]
    assert alice.get("/api/diary").json()[0]["tags"] == ["rock"]
    assert len(bob.get("/api/bookmarks").json()) == 1  # untouched


def test_restore_rejects_bad_files_and_keeps_data(app):
    client = signed_up(app)
    client.post("/api/bookmarks", json=BOOKMARK)
    orphan = {"version": 1, "bookmarks": [], "diary": [{"bookmark_id": 9, "logged_on": "2020-01-02"}]}
    assert client.put("/api/backup", json=orphan).status_code == 422
    assert client.put("/api/backup", json={"version": 2, "bookmarks": [], "diary": []}).status_code == 422
    assert len(client.get("/api/bookmarks").json()) == 1


def test_backup_filename_has_timestamp(app):
    response = signed_up(app).get("/api/backup")
    assert "music-bookmark-backup-2" in response.headers["content-disposition"]
    assert response.json()["exported_at"]
