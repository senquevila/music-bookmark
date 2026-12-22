import asyncio
import logging

import httpx

from app.musicbrainz import AlbumInfo, AlbumNotFound, AlbumResult, MusicbrainzUnavailable, Track

API_URL = "https://api.deezer.com"
TIMEOUT_SECONDS = 5
SEARCH_LIMIT = 25
NO_DATA = 800  # Deezer answers HTTP 200 with {"error": {"code": 800}} for an unknown id
KINDS = {"album": "studio", "compile": "compilation", "ep": "other"}  # singles are dropped

logger = logging.getLogger(__name__)


class DeezerUnavailable(MusicbrainzUnavailable):
    """Subclass so the existing 502 handler covers it too."""


def _date(album: dict) -> str:
    date = album.get("release_date") or ""
    return "" if date.startswith("0000") else date


def _field(name: str, value: str) -> str:
    return f'{name}:"{value.replace(chr(34), " ")}"'  # Deezer has no escape for quotes


class Deezer:
    """Same two calls as MusicBrainz, returning the same dataclasses. No key, no login."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self._client = httpx.AsyncClient(timeout=TIMEOUT_SECONDS, transport=transport)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get(self, path: str, **params) -> dict:
        try:
            response = await self._client.get(f"{API_URL}/{path}", params=params)
            data = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Deezer request failed: %s", type(exc).__name__)
            raise DeezerUnavailable("Deezer request failed") from None
        if response.status_code != 200 or not isinstance(data, dict):
            raise DeezerUnavailable("Deezer returned an error")
        if error := data.get("error"):
            if isinstance(error, dict) and error.get("code") == NO_DATA:
                raise AlbumNotFound("Not found")
            raise DeezerUnavailable("Deezer returned an error")
        return data

    async def _details(self, albums: list[dict]) -> None:
        """Search hits carry no date, popularity or type, so fetch those per album (in parallel).
        ponytail: up to SEARCH_LIMIT extra calls per search, well under Deezer's 50 per 5 s."""
        todo = [a for a in albums if "release_date" not in a]
        replies = await asyncio.gather(*(self._get(f"album/{a['id']}") for a in todo), return_exceptions=True)
        for album, reply in zip(todo, replies):
            if isinstance(reply, dict):
                album.update(release_date=reply.get("release_date"), fans=reply.get("fans"), record_type=reply.get("record_type"))

    async def search_albums(self, query: str, by: str = "album", sort: str = "date", artist: str = "") -> list[AlbumResult]:
        try:
            if artist and by != "artist":  # narrow album/song hits to one artist
                query = f'{_field("track" if by == "song" else "album", query)} {_field("artist", artist)}'
            if by == "song":
                found: dict[tuple[str, int], dict] = {}
                for t in (await self._get("search/track", q=query, limit=SEARCH_LIMIT))["data"]:
                    found.setdefault((t["title"].casefold(), t["album"]["id"]), {**t["album"], "artist": t["artist"], "song": t["title"], "rank": t.get("rank")})
                albums = list(found.values())
            elif by == "artist":
                artists = (await self._get("search/artist", q=query, limit=1))["data"]
                if not artists:
                    return []
                reply = await self._get(f"artist/{artists[0]['id']}/albums", limit=100)  # these carry dates
                albums = [{"artist": artists[0], **a} for a in reply["data"]]
            else:
                albums = (await self._get("search/album", q=query, limit=SEARCH_LIMIT))["data"]
            await self._details(albums)
            albums = [a for a in albums if (a.get("record_type") or "album") in KINDS]
            albums.sort(key=lambda a: _date(a) or "9999")  # oldest first; undated last
            if sort == "newest":
                albums.sort(key=lambda a: _date(a), reverse=True)
            elif sort == "popular":
                albums.sort(key=lambda a: -(a.get("rank") or a.get("fans") or 0) if by == "song" else -(a.get("fans") or 0))  # songs: track rank; stable: ties keep date order
            return [
                AlbumResult(
                    a["title"], a["artist"]["name"], a["cover_medium"], str(a["id"]),
                    kind=KINDS[a.get("record_type") or "album"], release_date=_date(a), song=a.get("song", ""),
                )
                for a in albums
            ]
        except (KeyError, TypeError, IndexError):
            raise DeezerUnavailable("Deezer sent an unexpected response") from None

    async def album_info(self, album_id: str) -> AlbumInfo:
        data = await self._get(f"album/{album_id}")
        try:
            tracks = [Track(t["title"], t.get("duration") or None) for t in data["tracks"]["data"]]
            return AlbumInfo(data["title"], data["artist"]["name"], data["cover_big"], str(data["id"]), tracks)
        except (KeyError, TypeError):
            raise DeezerUnavailable("Deezer sent an unexpected response") from None
