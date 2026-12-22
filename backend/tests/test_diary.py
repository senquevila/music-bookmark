from datetime import date, timedelta

from tests.conftest import signed_up
from tests.test_bookmarks import add


def test_log_lists_newest_first_and_snapshots_the_vote(app):
    client = signed_up(app)
    bookmark = add(client).json()
    client.put(f"/api/bookmarks/{bookmark['id']}/vote", json={"vote": 4})
    old = (date.today() - timedelta(days=3)).isoformat()
    client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": old, "review": "  classic ", "tags": [" Vinyl", "vinyl", "road trip"], "liked": True})
    client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": date.today().isoformat(), "vote": 5})  # a re-listen
    got = client.get("/api/diary").json()
    assert [e["logged_on"] for e in got] == [date.today().isoformat(), old]
    assert got[1]["review"] == "classic" and got[1]["vote"] == 4 and got[1]["bookmark"]["album_name"] == "The Wall"
    assert got[1]["tags"] == ["vinyl", "road trip"] and got[0]["tags"] == []
    assert got[1]["liked"] is True and got[0]["liked"] is False
    assert got[0]["vote"] == 5 and client.get("/api/bookmarks").json()[0]["vote"] == 5  # rating while logging updates the bookmark


def test_future_dates_and_other_users_bookmarks_are_refused(app):
    mine = signed_up(app, "alice")
    theirs = signed_up(app, "bobby")
    bookmark = add(mine).json()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    assert mine.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": tomorrow}).status_code == 422
    assert theirs.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": date.today().isoformat()}).status_code == 404


def test_diary_is_private_deletable_and_cleared_with_its_bookmark(app):
    mine = signed_up(app, "alice")
    theirs = signed_up(app, "bobby")
    bookmark = add(mine).json()
    today = {"logged_on": date.today().isoformat()}
    entry = mine.post(f"/api/bookmarks/{bookmark['id']}/log", json=today).json()
    assert theirs.get("/api/diary").json() == []
    assert theirs.delete(f"/api/diary/{entry['id']}").status_code == 404
    assert mine.delete(f"/api/diary/{entry['id']}").status_code == 204
    mine.post(f"/api/bookmarks/{bookmark['id']}/log", json=today)
    mine.delete(f"/api/bookmarks/{bookmark['id']}")
    assert mine.get("/api/diary").json() == []


def test_edit_updates_the_entry_and_the_bookmark_rating(app):
    mine = signed_up(app, "alice")
    theirs = signed_up(app, "bobby")
    bookmark = add(mine).json()
    entry = mine.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": date.today().isoformat()}).json()
    old = (date.today() - timedelta(days=1)).isoformat()
    body = {"logged_on": old, "review": "better now", "tags": ["vinyl"], "liked": True, "vote": 3}
    assert theirs.put(f"/api/diary/{entry['id']}", json=body).status_code == 404
    got = mine.put(f"/api/diary/{entry['id']}", json=body).json()
    assert (got["logged_on"], got["review"], got["tags"], got["liked"], got["vote"]) == (old, "better now", ["vinyl"], True, 3)
    assert mine.get("/api/bookmarks").json()[0]["vote"] == 3


def test_half_stars_are_kept_and_other_fractions_refused(app):
    client = signed_up(app)
    bookmark = add(client).json()
    today = date.today().isoformat()
    assert client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": today, "vote": 3.5}).json()["vote"] == 3.5
    assert client.get("/api/bookmarks").json()[0]["vote"] == 3.5
    assert client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": today, "vote": 3.3}).status_code == 422
