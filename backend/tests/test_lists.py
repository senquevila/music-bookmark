from tests.conftest import signed_up

WALL = {"album_name": "The Wall", "artist_name": "Pink Floyd", "cover_url": "https://i/w.png"}
NUMB = {**WALL, "song_name": "Comfortably Numb"}


def test_create_edit_delete_list(app):
    alice = signed_up(app)
    wall, numb = (alice.post("/api/bookmarks", json=b).json()["id"] for b in (WALL, NUMB))
    made = alice.post("/api/lists", json={"name": " Floyd ", "bookmark_ids": [wall, wall]})
    assert made.status_code == 201
    lst = made.json()
    assert lst["name"] == "Floyd" and [b["id"] for b in lst["items"]] == [wall] and len(lst["token"]) >= 20
    edited = alice.put(f"/api/lists/{lst['id']}", json={"name": "Floyd", "bookmark_ids": [numb, wall]}).json()
    assert [b["id"] for b in edited["items"]] == [numb, wall] and edited["token"] == lst["token"]
    alice.delete(f"/api/bookmarks/{numb}")  # removing a bookmark takes it out of its lists
    assert [b["id"] for b in alice.get("/api/lists").json()[0]["items"]] == [wall]
    assert alice.delete(f"/api/lists/{lst['id']}").status_code == 204
    assert alice.get("/api/lists").json() == [] and len(alice.get("/api/bookmarks").json()) == 1


def test_lists_are_private_except_through_the_link(app):
    alice, bob = signed_up(app), signed_up(app, "bob")
    wall = alice.post("/api/bookmarks", json=WALL).json()["id"]
    assert bob.post("/api/lists", json={"name": "x", "bookmark_ids": [wall]}).status_code == 404
    lst = alice.post("/api/lists", json={"name": "Floyd", "bookmark_ids": [wall]}).json()
    assert bob.get("/api/lists").json() == []
    assert bob.put(f"/api/lists/{lst['id']}", json={"name": "mine"}).status_code == 404
    assert bob.delete(f"/api/lists/{lst['id']}").status_code == 404
    assert bob.get("/api/lists/shared/nope").status_code == 404
    shared = bob.get(f"/api/lists/shared/{lst['token']}").json()
    assert shared["name"] == "Floyd" and shared["owner"] == "alice" and shared["mine"] is False
    assert "vote" not in shared["items"][0] and "id" not in shared["items"][0]


def test_accept_copies_the_list_and_reuses_existing_bookmarks(app):
    alice, bob = signed_up(app), signed_up(app, "bob")
    ids = [alice.post("/api/bookmarks", json=b).json()["id"] for b in (WALL, NUMB)]
    alice.put(f"/api/bookmarks/{ids[0]}/vote", json={"vote": 5})
    token = alice.post("/api/lists", json={"name": "Floyd", "bookmark_ids": ids}).json()["token"]
    wall = {"album_name": "the wall", "artist_name": "pink floyd"}
    bobs_wall = bob.post("/api/bookmarks", json=wall).json()
    copy = bob.post(f"/api/lists/shared/{token}/accept")
    assert copy.status_code == 201
    copy = copy.json()
    assert copy["name"] == "Floyd" and copy["token"] != token
    assert copy["items"][0]["id"] == bobs_wall["id"] and copy["items"][1]["song_name"] == "Comfortably Numb"
    assert all(b["vote"] == 0 for b in copy["items"])  # alice's stars stay hers
    assert len(bob.get("/api/bookmarks").json()) == 2
    alice.delete(f"/api/bookmarks/{ids[1]}")  # bob's copy no longer depends on alice's
    assert len(bob.get("/api/lists").json()[0]["items"]) == 2


def test_backup_round_trips_lists(app):
    alice = signed_up(app)
    wall = alice.post("/api/bookmarks", json=WALL).json()["id"]
    alice.post("/api/lists", json={"name": "Floyd", "bookmark_ids": [wall]})
    backup = alice.get("/api/backup").json()
    assert backup["lists"] == [{"name": "Floyd", "bookmark_ids": [wall]}]
    assert alice.put("/api/backup", json=backup).status_code == 204
    lists = alice.get("/api/lists").json()
    assert lists[0]["name"] == "Floyd" and lists[0]["items"][0]["album_name"] == "The Wall"
    bad = {**backup, "lists": [{"name": "x", "bookmark_ids": [999]}]}
    assert alice.put("/api/backup", json=bad).status_code == 422


def test_delete_list_and_everything_in_it(app):
    alice, bob = signed_up(app), signed_up(app, "bob")
    wall, numb = (alice.post("/api/bookmarks", json=b).json()["id"] for b in (WALL, NUMB))
    animals = {"album_name": "Animals", "artist_name": "Pink Floyd"}
    other = alice.post("/api/bookmarks", json=animals).json()["id"]
    alice.post(f"/api/bookmarks/{wall}/log", json={"logged_on": "2020-01-02"})
    first = alice.post("/api/lists", json={"name": "a", "bookmark_ids": [wall, numb]}).json()
    second = alice.post("/api/lists", json={"name": "b", "bookmark_ids": [wall, other]}).json()
    bob.post(f"/api/lists/shared/{first['token']}/accept")
    assert bob.delete(f"/api/lists/{first['id']}?bookmarks=true").status_code == 404
    assert alice.delete(f"/api/lists/{first['id']}?bookmarks=true").status_code == 204
    assert [b["id"] for b in alice.get("/api/bookmarks").json()] == [other]
    assert alice.get("/api/diary").json() == []
    assert [x["id"] for x in alice.get("/api/lists").json()] == [second["id"]]
    assert [b["id"] for b in alice.get("/api/lists").json()[0]["items"]] == [other]
    assert len(bob.get("/api/bookmarks").json()) == 2  # bob's copy is his own
