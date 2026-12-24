import secrets

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.errors import ApiError
from app.models import Bookmark, BookmarkList, ListItem, LogEntry, User, utcnow
from app.schemas import BackupFile, BookmarkIn, BookmarkOut, DiaryOut, LogIn, PinIn, VoteIn

router = APIRouter(prefix="/bookmarks")
diary = APIRouter(prefix="/diary")
backup = APIRouter(prefix="/backup")


def new_token() -> str:
    return secrets.token_urlsafe(16)


def album_key(album: str, song: str | None = None) -> str:
    # ponytail: a song reuses the album_key column (unique with user + artist) as "song:<song>|<album>",
    # so no table rebuild is needed. An album literally titled that way would collide; ignore.
    key = album.strip().casefold()
    return f"song:{song.strip().casefold()}|{key}" if song else key


def find_bookmark(
    db: DbSession, user_id: int, artist: str, album: str, song: str | None = None
) -> Bookmark | None:
    """Same album (or song) = same artist and name, ignoring case and surrounding spaces (AC4.2)."""
    return db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == user_id,
            Bookmark.artist_key == artist.strip().casefold(),
            Bookmark.album_key == album_key(album, song),
        )
    )


def new_bookmark(user_id: int, b: BookmarkIn, **extra) -> Bookmark:
    return Bookmark(
        user_id=user_id,
        album_name=b.album_name,
        artist_name=b.artist_name,
        artist_key=b.artist_name.strip().casefold(),
        album_key=album_key(b.album_name, b.song_name),
        song_name=b.song_name,
        release_date=b.release_date or None,
        cover_url=b.cover_url,
        mbid=b.mbid,
        **extra,
    )


def remove_bookmarks(db: DbSession, ids: list[int]) -> None:
    """Delete bookmarks with their diary entries and list places (SQLite doesn't enforce the cascades)."""
    db.execute(delete(LogEntry).where(LogEntry.bookmark_id.in_(ids)))
    db.execute(delete(ListItem).where(ListItem.bookmark_id.in_(ids)))
    db.execute(delete(Bookmark).where(Bookmark.id.in_(ids)))


@router.get("", response_model=list[BookmarkOut])
def list_bookmarks(
    unlogged: bool = False, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    query = select(Bookmark).where(Bookmark.user_id == user.id)
    if unlogged:  # the bookmarks page only shows what's still to listen to; logged ones live in the diary
        query = query.where(~select(LogEntry.id).where(LogEntry.bookmark_id == Bookmark.id).exists())
    order = Bookmark.pinned.desc(), Bookmark.created_at.desc(), Bookmark.id.desc()
    return db.scalars(query.order_by(*order)).all()


@router.post("", response_model=BookmarkOut, status_code=201)
def create_bookmark(
    body: BookmarkIn,
    response: Response,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    existing = find_bookmark(db, user.id, body.artist_name, body.album_name, body.song_name)
    if existing is None:
        db.add(new_bookmark(user.id, body))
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
    remove_bookmarks(db, [bookmark.id])
    db.commit()


@router.put("/{bookmark_id}/vote", response_model=BookmarkOut)
def vote_bookmark(
    bookmark_id: int,
    body: VoteIn,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    bookmark.vote = body.vote
    db.commit()
    return bookmark


@router.put("/{bookmark_id}/pin", response_model=BookmarkOut)
def pin_bookmark(
    bookmark_id: int,
    body: PinIn,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    bookmark.pinned = body.pinned
    db.commit()
    return bookmark


@router.post("/{bookmark_id}/log", response_model=DiaryOut, status_code=201)
def log_bookmark(
    bookmark_id: int,
    body: LogIn,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    bookmark = db.scalar(select(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user.id))
    if bookmark is None:
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    if body.vote is not None:
        bookmark.vote = body.vote
    # ponytail: app-level check, a unique (bookmark_id, logged_on) index if concurrent double-posts matter
    same_day = LogEntry.bookmark_id == bookmark.id, LogEntry.logged_on == body.logged_on
    entry = db.scalar(select(LogEntry).where(*same_day))
    if entry is None:  # logging the same album again on the same day updates that day's entry instead
        entry = LogEntry(user_id=user.id, bookmark=bookmark, logged_on=body.logged_on)
        db.add(entry)
    entry.review, entry.tags, entry.liked = body.review or None, body.tags, body.liked
    entry.vote = bookmark.vote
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
    entry.logged_on, entry.review = body.logged_on, body.review or None
    entry.tags, entry.liked = body.tags, body.liked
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


@backup.get("")
def download_backup(user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    """Everything this user owns (bookmarks and diary) as one JSON file. Other accounts are never included."""
    bookmarks = db.scalars(select(Bookmark).where(Bookmark.user_id == user.id).order_by(Bookmark.id)).all()
    entries = db.scalars(select(LogEntry).where(LogEntry.user_id == user.id).order_by(LogEntry.id)).all()
    lists = db.scalars(
        select(BookmarkList).where(BookmarkList.user_id == user.id).order_by(BookmarkList.id)
    ).all()
    now = utcnow()
    body = {
        "version": 1,
        "exported_at": now.isoformat(),
        "bookmarks": [BookmarkOut.model_validate(b).model_dump(mode="json") for b in bookmarks],
        "diary": [
            {"bookmark_id": e.bookmark_id, "logged_on": e.logged_on.isoformat(), "review": e.review,
             "tags": e.tags, "liked": e.liked, "vote": e.vote}
            for e in entries
        ],
        "lists": [{"name": x.name, "bookmark_ids": [i.bookmark_id for i in x.items]} for x in lists],
    }
    filename = f"music-bookmark-backup-{now:%Y%m%d-%H%M%S}.json"
    return JSONResponse(body, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@backup.put("", status_code=204)
def restore_backup(
    body: BackupFile, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    """Replace this user's bookmarks, diary and lists with the file's.

    All or nothing. Lists get new share links.
    """
    ids = {b.id for b in body.bookmarks}
    listed = {i for x in body.lists for i in x.bookmark_ids}
    orphan_entry = any(e.bookmark_id not in ids for e in body.diary)
    if len(ids) != len(body.bookmarks) or orphan_entry or not listed <= ids:
        raise ApiError(422, "invalid_backup", "This backup file is inconsistent.")
    keys = {(b.artist_name.casefold(), album_key(b.album_name, b.song_name)) for b in body.bookmarks}
    if len(keys) != len(body.bookmarks):
        raise ApiError(422, "invalid_backup", "This backup file has duplicate bookmarks.")
    mine = select(BookmarkList.id).where(BookmarkList.user_id == user.id)
    db.execute(delete(ListItem).where(ListItem.list_id.in_(mine)))
    db.execute(delete(BookmarkList).where(BookmarkList.user_id == user.id))
    db.execute(delete(LogEntry).where(LogEntry.user_id == user.id))
    db.execute(delete(Bookmark).where(Bookmark.user_id == user.id))
    created = {
        b.id: new_bookmark(
            user.id, b, vote=b.vote, pinned=b.pinned, **({"created_at": b.created_at} if b.created_at else {})
        )
        for b in body.bookmarks
    }
    db.add_all(created.values())
    db.flush()
    db.add_all(
        LogEntry(user_id=user.id, bookmark_id=created[e.bookmark_id].id, logged_on=e.logged_on,
                 review=e.review,
                 tags=e.tags, liked=e.liked, vote=e.vote or 0)
        for e in body.diary
    )
    db.add_all(
        BookmarkList(user_id=user.id, name=x.name, token=new_token(),
                     items=[ListItem(bookmark_id=created[i].id) for i in dict.fromkeys(x.bookmark_ids)])
        for x in body.lists
    )
    db.commit()
