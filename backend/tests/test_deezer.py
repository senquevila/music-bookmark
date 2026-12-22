import httpx

from tests.conftest import signed_up


def art(id, title, date=None, fans=0, kind="album"):
    album = {"id": id, "title": title, "cover_medium": f"https://c/{id}.jpg", "record_type": kind, "artist": {"name": "Pink Floyd"}}
    return {**album, "release_date": date, "fans": fans} if date else album


def route(request: httpx.Request) -> httpx.Response:
    path = request.url.path
    if path == "/search/album":
        return httpx.Response(200, json={"data": [art(1, "The Wall"), art(2, "Single", kind="single")]})
    if path == "/search/track":
        track = {"title": "Comfortably Numb", "artist": {"name": "Pink Floyd"}, "album": {"id": 1, "title": "The Wall", "cover_medium": "https://c/1.jpg"}}
        return httpx.Response(200, json={"data": [track, track]})  # duplicate hit → one result
    if path == "/album/1":
        return httpx.Response(200, json={**art(1, "The Wall", "1979-11-30", 9), "cover_big": "https://c/1b.jpg", "tracks": {"data": [{"title": "Hey You", "duration": 280}]}})
    if path == "/album/2":
        return httpx.Response(200, json=art(2, "Single", "1980", kind="single"))
    return httpx.Response(200, json={"error": {"code": 800}})


def test_album_search_fills_dates_and_drops_singles(app, fake_deezer, fake_musicbrainz):
    fake_deezer.reply_with(route)
    got = signed_up(app).get("/api/albums/search", params={"q": "wall"}).json()
    assert [(a["name"], a["release_date"], a["mbid"]) for a in got] == [("The Wall", "1979-11-30", "1")]
    assert not fake_musicbrainz.requests


def test_song_search_dedupes_and_names_the_song(app, fake_deezer):
    fake_deezer.reply_with(route)
    got = signed_up(app).get("/api/albums/search", params={"q": "numb", "by": "song"}).json()
    assert [(a["song"], a["name"]) for a in got] == [("Comfortably Numb", "The Wall")]


def test_deezer_album_info_and_unknown_id(app, fake_deezer):
    fake_deezer.reply_with(route)
    client = signed_up(app)
    info = client.get("/api/albums/1").json()
    assert info["name"] == "The Wall" and info["tracks"] == [{"name": "Hey You", "duration": 280}]
    assert client.get("/api/albums/999").status_code == 404


def test_empty_deezer_result_falls_back_to_musicbrainz(app, fake_deezer, fake_musicbrainz):
    fake_deezer.reply({"data": []})
    fake_musicbrainz.reply({"release-groups": []})
    assert signed_up(app).get("/api/albums/search", params={"q": "zzz"}).json() == []
    assert fake_musicbrainz.requests


def test_artist_filter_narrows_album_and_song_queries(app, fake_deezer):
    fake_deezer.reply_with(route)
    client = signed_up(app)
    client.get("/api/albums/search", params={"q": "wall", "artist": "pink floyd"})
    client.get("/api/albums/search", params={"q": "numb", "by": "song", "artist": 'pink "floyd"'})
    queries = {r.url.path: r.url.params["q"] for r in fake_deezer.requests if r.url.path.startswith("/search")}
    assert queries == {"/search/album": 'album:"wall" artist:"pink floyd"', "/search/track": 'track:"numb" artist:"pink  floyd "'}
