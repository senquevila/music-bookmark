from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from pydantic import StringConstraints
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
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
):
    return await request.app.state.musicbrainz.search_albums(q, by, sort)


# Declared after /search so "search" isn't taken for an mbid.
@router.get("/{mbid}", response_model=AlbumInfoOut)
async def info(
    mbid: UUID,
    request: Request,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    found = await request.app.state.musicbrainz.album_info(str(mbid))
    bookmark = find_bookmark(db, user.id, found.artist, found.name)
    return AlbumInfoOut(
        name=found.name,
        artist=found.artist,
        cover_url=found.cover_url,
        mbid=found.mbid,
        tracks=[TrackOut(name=t.name, duration=t.duration) for t in found.tracks],
        bookmark_id=bookmark.id if bookmark else None,
    )
