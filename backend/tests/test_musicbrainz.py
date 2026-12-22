import asyncio

import httpx
import pytest

from app import musicbrainz
from app.musicbrainz import MusicBrainz

pytestmark = pytest.mark.anyio

MBID = "11111111-2222-3333-4444-555555555555"
SEARCH_PAYLOAD = {
    "release-groups": [
        {
            "id": MBID,
            "title": "The Wall",
            "artist-credit": [{"name": "Pink Floyd", "joinphrase": ""}],
        },
        {
            "id": "22222222-2222-3333-4444-555555555555",
            "title": "Collab",
            "artist-credit": [{"name": "A", "joinphrase": " & "}, {"name": "B", "joinphrase": ""}],
        },
    ]
}
GROUP = {"id": MBID, "title": "The Wall", "artist-credit": [{"name": "Pink Floyd", "joinphrase": ""}]}


def release(*discs):
    return {"releases": [{"media": [{"tracks": d} for d in discs]}]}


@pytest.fixture
async def mb(fake_musicbrainz, limiter):
    client = MusicBrainz("me@example.com", httpx.MockTransport(fake_musicbrainz), limiter)
    yield client
    await client.aclose()


# --- NFR6: identification and rate limit ---


async def test_every_request_carries_the_user_agent(fake_musicbrainz, limiter):
    for contact, expected in [
        ("me@example.com", "MusicBookmark/0.1 ( me@example.com )"),
        ("", "MusicBookmark/0.1"),
    ]:
        client = MusicBrainz(contact, httpx.MockTransport(fake_musicbrainz), limiter)
        fake_musicbrainz.reply(SEARCH_PAYLOAD)
        await client.search_albums("wall")
        assert fake_musicbrainz.requests[-1].headers["user-agent"] == expected
        await client.aclose()


async def test_calls_are_spaced_even_when_they_arrive_together(mb, fake_musicbrainz, clock):
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    await asyncio.gather(*(mb.search_albums(f"q{i}") for i in range(3)))
    assert len(fake_musicbrainz.requests) == 3
    assert clock.sleeps == pytest.approx([1.1, 1.1])  # the first call goes straight out


async def test_no_wait_when_enough_time_has_passed(mb, fake_musicbrainz, clock):
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    await mb.search_albums("a")
    clock.now += 5
    await mb.search_albums("b")
    assert clock.sleeps == []


# --- errors (AC2.5) ---


@pytest.mark.parametrize("failure", ["timeout", "5xx", "503", "not-json", "not-an-object"])
async def test_failures_are_unavailable_and_never_leak_the_url(mb, fake_musicbrainz, failure):
    match failure:
        case "timeout":
            fake_musicbrainz.fail(
                httpx.ReadTimeout("timed out for https://musicbrainz.org/ws/2/x?query=secret")
            )
        case "5xx":
            fake_musicbrainz.reply({}, status=500)
        case "503":
            fake_musicbrainz.reply({"error": "rate limited"}, status=503)
        case "not-json":
            fake_musicbrainz.reply_raw("<html>oops</html>")
        case "not-an-object":
            fake_musicbrainz.reply([1, 2])
    with pytest.raises(musicbrainz.MusicbrainzUnavailable) as exc:
        await mb.search_albums("secret")
    assert "secret" not in str(exc.value) and "musicbrainz.org" not in str(exc.value)
    assert exc.value.__cause__ is None


async def test_one_503_is_retried_after_the_rate_limit_gap(mb, fake_musicbrainz, clock):
    replies = iter([httpx.Response(503), httpx.Response(200, json=SEARCH_PAYLOAD)])
    fake_musicbrainz.reply_with(lambda request: next(replies))
    assert len(await mb.search_albums("wall")) == 2
    assert len(fake_musicbrainz.requests) == 2 and clock.sleeps == pytest.approx([1.1])


async def test_persistent_503_gives_up_after_retries(mb, fake_musicbrainz):
    fake_musicbrainz.reply({}, status=503)
    with pytest.raises(musicbrainz.MusicbrainzUnavailable):
        await mb.search_albums("wall")
    assert len(fake_musicbrainz.requests) == musicbrainz.RETRIES + 1


async def test_unexpected_shape_is_unavailable(mb, fake_musicbrainz):
    fake_musicbrainz.reply({"release-groups": [{"title": "no id"}]})
    with pytest.raises(musicbrainz.MusicbrainzUnavailable):
        await mb.search_albums("x")


# --- search_albums (AC2.1, AC2.2, AC2.4) ---


async def test_search_maps_title_artist_credit_and_cover(mb, fake_musicbrainz):
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    first, second = await mb.search_albums("wall")
    assert (first.name, first.artist, first.mbid) == ("The Wall", "Pink Floyd", MBID)
    assert first.cover_url == f"https://coverartarchive.org/release-group/{MBID}/front-250"
    assert second.artist == "A & B"


async def test_popular_sort_orders_by_listenbrainz_and_survives_its_failure(mb, fake_musicbrainz):
    def group(id, date):
        credit = [{"name": "A", "joinphrase": "", "artist": {"id": "art"}}]
        return {"id": id, "title": id, "artist-credit": credit, "first-release-date": date}

    groups = {"release-groups": [group("old", "1970"), group("hit", "1990")]}
    listens = [{"release_group_mbid": "hit", "total_listen_count": 5}]

    def handler(request):
        host = request.url.host
        return httpx.Response(200, json=listens if "listenbrainz" in host else groups)

    fake_musicbrainz.reply_with(handler)
    assert [a.mbid for a in await mb.search_albums("a", "artist", "popular")] == ["hit", "old"]
    assert [a.mbid for a in await mb.search_albums("a", "artist", "date")] == ["old", "hit"]
    assert [a.mbid for a in await mb.search_albums("a", "artist", "newest")] == ["hit", "old"]
    listens = None  # ListenBrainz sends junk: fall back to date order
    assert [a.mbid for a in await mb.search_albums("a", "artist", "popular")] == ["old", "hit"]


async def test_song_search_returns_songs_on_their_best_album(mb, fake_musicbrainz):
    def release(rg, date, primary="Album", secondary=None):
        group = {"id": rg, "title": rg, "primary-type": primary, "secondary-types": secondary}
        return {"release-group": group, "date": date}

    credit = [{"name": "A", "joinphrase": ""}]
    hit = {"title": "Hit", "artist-credit": credit, "releases": [
        release("best", "1999", secondary=["Compilation"]), release("lp", "2005"), release("lp", "2001"),
        release("single", "1990", "Single")]}
    only_single = {"title": "B-side", "artist-credit": credit, "releases": [release("single", "1990", "Single")]}
    fake_musicbrainz.reply({"recordings": [hit, only_single]})
    [found] = await mb.search_albums("hit", "song")
    assert (found.song, found.name, found.artist, found.release_date, found.kind) == ("Hit", "lp", "A", "2001", "studio")


async def test_search_with_no_matches_is_empty(mb, fake_musicbrainz):
    fake_musicbrainz.reply({"release-groups": []})
    assert await mb.search_albums("zzz") == []


async def test_search_escapes_query_syntax_and_asks_for_albums_only(mb, fake_musicbrainz):
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    await mb.search_albums('AC/DC: "Back in Black" (live) && more')
    query = fake_musicbrainz.requests[0].url.params["query"]
    assert query == r"(AC\/DC\: \"Back in Black\" \(live\) \&\& more) AND primarytype:album"
    assert fake_musicbrainz.requests[0].url.params["fmt"] == "json"


# --- album_info (AC3.1) ---


def info_handler(releases_payload, group_status=200):
    def handler(request):
        if request.url.path.endswith(f"/release-group/{MBID}"):
            return httpx.Response(group_status, json=GROUP)
        return httpx.Response(200, json=releases_payload)

    return handler


async def test_info_flattens_tracks_across_discs_and_converts_length(mb, fake_musicbrainz):
    fake_musicbrainz.reply_with(
        info_handler(
            release(
                [{"title": "In the Flesh?", "length": 199000}, {"title": "No Length", "length": None}],
                [{"title": "Hey You", "length": 281400}],
            )
        )
    )
    info = await mb.album_info(MBID)
    assert (info.name, info.artist, info.mbid) == ("The Wall", "Pink Floyd", MBID)
    assert info.cover_url.endswith(f"/{MBID}/front-500")
    assert [(t.name, t.duration) for t in info.tracks] == [
        ("In the Flesh?", 199),
        ("No Length", None),
        ("Hey You", 281),
    ]
    assert fake_musicbrainz.requests[1].url.params["status"] == "official"


async def test_info_without_an_official_release_has_no_tracks(mb, fake_musicbrainz):
    fake_musicbrainz.reply_with(info_handler({"releases": []}))
    assert (await mb.album_info(MBID)).tracks == []


async def test_unknown_album_is_not_found(mb, fake_musicbrainz):
    fake_musicbrainz.reply({"error": "Not Found"}, status=404)
    with pytest.raises(musicbrainz.AlbumNotFound):
        await mb.album_info(MBID)


async def test_artist_filter_is_added_to_the_query(mb, fake_musicbrainz):
    fake_musicbrainz.reply(SEARCH_PAYLOAD)
    await mb.search_albums("wall", "album", "date", "Pink Floyd")
    assert fake_musicbrainz.requests[0].url.params["query"] == r"(wall) AND artist:(Pink\ Floyd) AND primarytype:album"
