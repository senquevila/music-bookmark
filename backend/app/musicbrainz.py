import asyncio
import logging
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import httpx

API_URL = "https://musicbrainz.org/ws/2"
COVER_URL = "https://coverartarchive.org/release-group/{mbid}/front-{size}"
TIMEOUT_SECONDS = 5
MIN_INTERVAL_SECONDS = 1.1  # MusicBrainz allows 1 request/second; keep a margin
SEARCH_LIMIT = 30
RETRIES = 3  # extra attempts after a 503
LUCENE_SPECIAL = re.compile(r'([+\-!(){}\[\]^"~*?:\\/&|])')

logger = logging.getLogger(__name__)
for _name in ("httpx", "httpcore"):
    logging.getLogger(_name).setLevel(logging.WARNING)


class MusicbrainzUnavailable(Exception):
    pass


class AlbumNotFound(Exception):
    pass


@dataclass
class AlbumResult:
    name: str
    artist: str
    cover_url: str
    mbid: str


@dataclass
class Track:
    name: str
    duration: int | None


@dataclass
class AlbumInfo(AlbumResult):
    tracks: list[Track]


class RateLimiter:
    """Spaces requests at least `interval` seconds apart, for every caller together (NFR6).

    ponytail: in-process; fine for one process. A multi-process deploy would need a shared limiter.
    """

    def __init__(
        self,
        interval: float = MIN_INTERVAL_SECONDS,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ):
        self.interval, self.clock, self.sleep = interval, clock, sleep  # clock/sleep: injectable for tests
        self._lock = asyncio.Lock()
        self._last: float | None = None

    async def wait(self) -> None:
        async with self._lock:  # one caller at a time, so they queue up in order
            if self._last is not None:
                delay = self._last + self.interval - self.clock()
                if delay > 0:
                    await self.sleep(delay)
            self._last = self.clock()


def cover_url(mbid: str, size: int) -> str:
    """Built, not fetched: many albums have no art and the archive then answers 404, which the
    frontend shows as a placeholder."""
    return COVER_URL.format(mbid=mbid, size=size)


def escape_query(text: str) -> str:
    """MusicBrainz search uses Lucene syntax; escape its special characters so the text is plain words."""
    return LUCENE_SPECIAL.sub(r"\\\1", text)


def _artist(credit) -> str:
    return "".join(c["name"] + c.get("joinphrase", "") for c in credit).strip()


class MusicBrainz:
    def __init__(
        self,
        contact: str = "",
        transport: httpx.AsyncBaseTransport | None = None,
        limiter: RateLimiter | None = None,
    ):
        agent = f"MusicBookmark/0.1 ( {contact} )" if contact else "MusicBookmark/0.1"
        self._client = httpx.AsyncClient(
            timeout=TIMEOUT_SECONDS, transport=transport, headers={"User-Agent": agent}
        )
        self.limiter = limiter or RateLimiter()

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get(self, path: str, **params) -> dict:
        """One MusicBrainz call. Every failure becomes one of our own errors, with no URL in it."""
        for attempt in range(RETRIES + 1):
            await self.limiter.wait()
            try:
                response = await self._client.get(f"{API_URL}/{path}", params={**params, "fmt": "json"})
            except httpx.HTTPError as exc:
                logger.warning("MusicBrainz request failed: %s", type(exc).__name__)
                raise MusicbrainzUnavailable("MusicBrainz request failed") from None
            # 503 usually means MusicBrainz is shedding load (anonymous clients share one budget),
            # and it clears within a second or two, so retry once. The limiter spaces the retry.
            if response.status_code != 503 or attempt == RETRIES:
                break
            logger.warning("MusicBrainz HTTP 503, retrying")
        if response.status_code == 404:
            raise AlbumNotFound("Not found")
        if response.status_code != 200:
            logger.warning("MusicBrainz HTTP %s", response.status_code)
            raise MusicbrainzUnavailable("MusicBrainz returned an error")
        try:
            data = response.json()
        except ValueError:
            logger.warning("MusicBrainz sent non-JSON")
            raise MusicbrainzUnavailable("MusicBrainz sent an unreadable response") from None
        if not isinstance(data, dict):
            raise MusicbrainzUnavailable("MusicBrainz sent an unexpected response")
        return data

    async def search_albums(self, query: str, by: str = "album") -> list[AlbumResult]:
        text = escape_query(query)
        field = "artist:" if by == "artist" else ""
        data = await self._get(
            "release-group",
            query=f"{field}({text}) AND primarytype:album",
            limit=SEARCH_LIMIT,
        )
        try:
            return [
                AlbumResult(g["title"], _artist(g["artist-credit"]), cover_url(g["id"], 250), g["id"])
                for g in data.get("release-groups", [])
            ]
        except (KeyError, TypeError):
            raise MusicbrainzUnavailable("MusicBrainz sent an unexpected response") from None

    async def album_info(self, mbid: str) -> AlbumInfo:
        # Two calls: a release group (the "album") has no tracks, only its releases (editions) do.
        # ponytail: the tracklist is the first official release MusicBrainz returns, not the "best"
        # edition. Add edition picking only if wrong tracklists annoy the owner.
        group = await self._get(f"release-group/{mbid}", inc="artist-credits")
        releases = await self._get(
            "release", **{"release-group": mbid, "status": "official", "inc": "recordings", "limit": 1}
        )
        try:
            first = (releases.get("releases") or [{}])[0]
            tracks = [
                Track(t["title"], round(t["length"] / 1000) if t.get("length") else None)
                for medium in first.get("media", [])
                for t in medium.get("tracks", [])
            ]
            return AlbumInfo(
                group["title"], _artist(group["artist-credit"]), cover_url(mbid, 500), mbid, tracks
            )
        except (KeyError, TypeError):
            raise MusicbrainzUnavailable("MusicBrainz sent an unexpected response") from None
