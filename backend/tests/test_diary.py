from datetime import date, timedelta

from tests.conftest import signed_up
from tests.test_bookmarks import add


def test_log_lists_newest_first_and_snapshots_the_vote(app):
    client = signed_up(app)
    bookmark = add(client).json()
    client.put(f"/api/bookmarks/{bookmark['id']}/vote", json={"vote": 4})
    old = (date.today() - timedelta(days=3)).isoformat()
    client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": old, "review": "  classic ", "tags": [" Vinyl", "vinyl", "road trip"], "liked": True})
    client.post(f"/api/bookmarks/{bookmark['id']}/log", json={"logged_on": date.today().isoformat()})  # a re-listen
    got = client.get("/api/diary").json()
    assert [e["logged_on"] for e in got] == [date.today().isoformat(), old]
    assert got[1]["review"] == "classic" and got[1]["vote"] == 4 and got[1]["bookmark"]["album_name"] == "The Wall"
    assert got[1]["tags"] == ["vinyl", "road trip"] and got[0]["tags"] == []
    assert got[1]["liked"] is True and got[0]["liked"] is False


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
