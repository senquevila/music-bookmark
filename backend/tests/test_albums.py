import httpx

from tests.conftest import signed_up
from tests.test_musicbrainz import GROUP, MBID, SEARCH_PAYLOAD, info_handler, release

OTHER_MBID = "99999999-2222-3333-4444-555555555555"


def tracks_payload():
    return release([{"title": "In the Flesh?", "length": 199000}])


def test_search_returns_results(app, fake_musicbrainz):
    client = signed_up(app)
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    body = client.get("/api/albums/search", params={"q": "wall"}).json()
    assert body[0] == {
        "name": "The Wall",
        "artist": "Pink Floyd",
        "cover_url": f"https://coverartarchive.org/release-group/{MBID}/front-250",
        "mbid": MBID,
        "kind": "studio",
        "release_date": "",
        "song": "",
        "bookmark_id": None,
    }


def test_blank_query_is_422_and_never_reaches_musicbrainz(app, fake_musicbrainz):
    client = signed_up(app)
    for q in ("", "   "):
        assert client.get("/api/albums/search", params={"q": q}).status_code == 422
    assert fake_musicbrainz.requests == []


def test_musicbrainz_trouble_is_502(app, fake_musicbrainz):
    client = signed_up(app)
    for trouble in (
        lambda: fake_musicbrainz.fail(httpx.ReadTimeout("slow")),
        lambda: fake_musicbrainz.reply({}, 500),
        lambda: fake_musicbrainz.reply({}, 503),
    ):
        trouble()
        response = client.get("/api/albums/search", params={"q": "wall"})
        assert response.status_code == 502 and response.json()["code"] == "musicbrainz_unavailable"


def test_info_returns_details_and_bookmark_state(app, fake_musicbrainz):
    client = signed_up(app)
    fake_musicbrainz.reply_with(info_handler(tracks_payload()))
    body = client.get(f"/api/albums/{MBID}").json()
    assert body["name"] == "The Wall" and body["bookmark_id"] is None
    assert body["tracks"] == [{"name": "In the Flesh?", "duration": 199}]

    saved = client.post(
        "/api/bookmarks", json={"album_name": " the wall ", "artist_name": "PINK FLOYD"}
    ).json()
    assert client.get(f"/api/albums/{MBID}").json()["bookmark_id"] == saved["id"]


def test_bookmark_state_is_per_user(app, fake_musicbrainz):
    alice, bob = signed_up(app, "alice"), signed_up(app, "bob")
    alice.post("/api/bookmarks", json={"album_name": GROUP["title"], "artist_name": "Pink Floyd"})
    fake_musicbrainz.reply_with(info_handler(tracks_payload()))
    assert bob.get(f"/api/albums/{MBID}").json()["bookmark_id"] is None


def test_unknown_album_is_404_and_bad_id_is_422(app, fake_musicbrainz):
    client = signed_up(app)
    fake_musicbrainz.reply({"error": "Not Found"}, status=404)
    response = client.get(f"/api/albums/{OTHER_MBID}")
    assert response.status_code == 404 and response.json()["code"] == "album_not_found"
    fake_musicbrainz.requests.clear()
    assert client.get("/api/albums/not-a-uuid").status_code == 422
    assert fake_musicbrainz.requests == []
