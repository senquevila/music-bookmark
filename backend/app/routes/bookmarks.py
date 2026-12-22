from fastapi import APIRouter, Depends, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.errors import ApiError
from app.models import Bookmark, LogEntry, User
from app.schemas import BookmarkIn, BookmarkOut, DiaryOut, LogIn, VoteIn

router = APIRouter(prefix="/bookmarks")
diary = APIRouter(prefix="/diary")


def album_key(album: str, song: str | None = None) -> str:
    # ponytail: a song reuses the album_key column (unique with user + artist) as "song:<song>|<album>",
    # so no table rebuild is needed. An album literally titled that way would collide; ignore.
    key = album.strip().casefold()
    return f"song:{song.strip().casefold()}|{key}" if song else key


def find_bookmark(db: DbSession, user_id: int, artist: str, album: str, song: str | None = None) -> Bookmark | None:
    """Same album (or song) = same artist and name, ignoring case and surrounding spaces (AC4.2)."""
    return db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == user_id,
            Bookmark.artist_key == artist.strip().casefold(),
            Bookmark.album_key == album_key(album, song),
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
    existing = find_bookmark(db, user.id, body.artist_name, body.album_name, body.song_name)
    if existing is None:
        db.add(
            Bookmark(
                user_id=user.id,
                album_name=body.album_name,
                artist_name=body.artist_name,
                album_key=album_key(body.album_name, body.song_name),
                song_name=body.song_name,
                release_date=body.release_date or None,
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
            return find_bookmark(db, user.id, body.artist_name, body.album_name, body.song_name)
        existing = find_bookmark(db, user.id, body.artist_name, body.album_name, body.song_name)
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
    db.execute(delete(LogEntry).where(LogEntry.bookmark_id == bookmark.id))  # SQLite doesn't enforce the cascade
    db.delete(bookmark)
    db.commit()


@router.put("/{bookmark_id}/vote", response_model=BookmarkOut)
def vote_bookmark(
    bookmark_id: int, body: VoteIn, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    bookmark.vote = body.vote
    db.commit()
    return bookmark


@router.post("/{bookmark_id}/log", response_model=DiaryOut, status_code=201)
def log_bookmark(
    bookmark_id: int, body: LogIn, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    if body.vote is not None:
        bookmark.vote = body.vote
    entry = LogEntry(
        user_id=user.id, bookmark=bookmark, logged_on=body.logged_on, review=body.review or None, tags=body.tags, liked=body.liked,
        vote=bookmark.vote,
    )
    db.add(entry)
    db.commit()
    return entry


@diary.get("", response_model=list[DiaryOut])
def list_diary(user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    query = select(LogEntry).where(LogEntry.user_id == user.id)
    return db.scalars(query.order_by(LogEntry.logged_on.desc(), LogEntry.id.desc())).all()


@diary.put("/{entry_id}", response_model=DiaryOut)
def edit_entry(
    entry_id: int, body: LogIn, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    entry = db.scalar(select(LogEntry).where(LogEntry.id == entry_id, LogEntry.user_id == user.id))
    if entry is None:
        raise ApiError(404, "entry_not_found", "Diary entry not found.")
    entry.logged_on, entry.review, entry.tags, entry.liked = body.logged_on, body.review or None, body.tags, body.liked
    if body.vote is not None:
        entry.vote = entry.bookmark.vote = body.vote
    db.commit()
    return entry


@diary.delete("/{entry_id}", status_code=204)
def delete_entry(entry_id: int, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    entry = db.scalar(select(LogEntry).where(LogEntry.id == entry_id, LogEntry.user_id == user.id))
    if entry is None:
        raise ApiError(404, "entry_not_found", "Diary entry not found.")
    db.delete(entry)
    db.commit()
