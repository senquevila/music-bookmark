from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.errors import ApiError
from app.models import Bookmark, User
from app.schemas import BookmarkIn, BookmarkOut

router = APIRouter(prefix="/bookmarks")


def find_bookmark(db: DbSession, user_id: int, artist: str, album: str) -> Bookmark | None:
    """Same album = same artist and name, ignoring case and surrounding spaces (AC4.2)."""
    return db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == user_id,
            Bookmark.artist_key == artist.strip().casefold(),
            Bookmark.album_key == album.strip().casefold(),
        )
    )


@router.get("", response_model=list[BookmarkOut])
def list_bookmarks(user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    query = select(Bookmark).where(Bookmark.user_id == user.id)
    return db.scalars(query.order_by(Bookmark.created_at.desc(), Bookmark.id.desc())).all()


@router.post("", response_model=BookmarkOut, status_code=201)
def create_bookmark(
    body: BookmarkIn,
    response: Response,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    existing = find_bookmark(db, user.id, body.artist_name, body.album_name)
    if existing is None:
        db.add(
            Bookmark(
                user_id=user.id,
                album_name=body.album_name,
                artist_name=body.artist_name,
                album_key=body.album_name.casefold(),
                artist_key=body.artist_name.casefold(),
                cover_url=body.cover_url,
                mbid=body.mbid,
            )
        )
        try:
            db.commit()
        except IntegrityError:  # a simultaneous request created it first
            db.rollback()
        else:
            return find_bookmark(db, user.id, body.artist_name, body.album_name)
        existing = find_bookmark(db, user.id, body.artist_name, body.album_name)
    response.status_code = 200
    return existing


@router.delete("/{bookmark_id}", status_code=204)
def delete_bookmark(
    bookmark_id: int, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    # Filtering by user makes someone else's ID look the same as a missing one (AC8.6).
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    db.delete(bookmark)
    db.commit()
