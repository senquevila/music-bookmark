from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Request
from pydantic import StringConstraints
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.deezer import DeezerUnavailable
from app.models import User
from app.routes.bookmarks import find_bookmark
from app.schemas import AlbumInfoOut, AlbumResultOut, TrackOut

router = APIRouter(prefix="/albums", dependencies=[Depends(security.current_user)])

SearchText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


@router.get("/search", response_model=list[AlbumResultOut])
async def search(
    request: Request,
    q: Annotated[SearchText, Query()],
    by: Literal["album", "artist", "song"] = "album",
    sort: Literal["date", "newest", "popular"] = "date",
    artist: Annotated[SearchText | None, Query()] = None,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    # Deezer first; MusicBrainz when it finds nothing or is down.
    try:
        found = await request.app.state.deezer.search_albums(q, by, sort, artist or "")
    except DeezerUnavailable:
        found = []
    results = found or await request.app.state.musicbrainz.search_albums(q, by, sort, artist or "")
    out, seen = [], set()
    for r in results:
        item = AlbumResultOut.model_validate(r, from_attributes=True)
        # Same artist + title + song is the same card (Deezer lists clean/explicit editions apart); first wins.
        key = (item.artist.strip().casefold(), item.name.strip().casefold(), item.song.strip().casefold())
        if key in seen:
            continue
        seen.add(key)
        bookmark = find_bookmark(db, user.id, item.artist, item.name, item.song or None)
        item.bookmark_id = bookmark.id if bookmark else None
        out.append(item)
    return out


# Declared after /search so "search" isn't taken for an id. A Deezer id is digits; a MusicBrainz one a UUID.
@router.get("/{mbid}", response_model=AlbumInfoOut)
async def info(
    mbid: Annotated[str, Path(pattern=r"^(\d+|[0-9a-fA-F-]{36})$")],
    request: Request,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    if mbid.isdigit():
        found = await request.app.state.deezer.album_info(mbid)
    else:
        found = await request.app.state.musicbrainz.album_info(str(UUID(mbid)))
    bookmark = find_bookmark(db, user.id, found.artist, found.name)
    return AlbumInfoOut(
        name=found.name,
        artist=found.artist,
        cover_url=found.cover_url,
        mbid=found.mbid,
        tracks=[TrackOut(name=t.name, duration=t.duration) for t in found.tracks],
        bookmark_id=bookmark.id if bookmark else None,
    )
