from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.errors import ApiError
from app.models import Bookmark, BookmarkList, ListItem, User
from app.routes.bookmarks import find_bookmark, new_bookmark, new_token, remove_bookmarks
from app.schemas import BookmarkIn, ListIn, ListOut, SharedListOut

router = APIRouter(prefix="/lists")


def out(lst: BookmarkList) -> ListOut:
    return ListOut(id=lst.id, name=lst.name, token=lst.token, items=[i.bookmark for i in lst.items])


def own_list(db: DbSession, user: User, list_id: int) -> BookmarkList:
    lst = db.scalar(select(BookmarkList).where(BookmarkList.id == list_id, BookmarkList.user_id == user.id))
    if lst is None:
        raise ApiError(404, "list_not_found", "List not found.")
    return lst


def shared_list(db: DbSession, token: str) -> BookmarkList:
    lst = db.scalar(select(BookmarkList).where(BookmarkList.token == token))
    if lst is None:
        raise ApiError(404, "list_not_found", "List not found.")
    return lst


def set_items(db: DbSession, user: User, lst: BookmarkList, ids: list[int]) -> None:
    ids = list(dict.fromkeys(ids))
    found = set(db.scalars(select(Bookmark.id).where(Bookmark.id.in_(ids), Bookmark.user_id == user.id)))
    if len(found) != len(ids):  # someone else's bookmark looks the same as a missing one
        raise ApiError(404, "bookmark_not_found", "Bookmark not found.")
    lst.items = [ListItem(bookmark_id=i) for i in ids]


@router.get("", response_model=list[ListOut])
def list_lists(user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    lists = db.scalars(
        select(BookmarkList).where(BookmarkList.user_id == user.id).order_by(BookmarkList.id.desc())
    )
    return [out(x) for x in lists]


@router.post("", response_model=ListOut, status_code=201)
def create_list(body: ListIn, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    lst = BookmarkList(user_id=user.id, name=body.name, token=new_token())
    set_items(db, user, lst, body.bookmark_ids)
    db.add(lst)
    db.commit()
    return out(lst)


@router.put("/{list_id}", response_model=ListOut)
def edit_list(
    list_id: int, body: ListIn, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)
):
    lst = own_list(db, user, list_id)
    lst.name = body.name
    lst.items = []
    db.flush()  # drop the old rows first, or re-adding one breaks the unique constraint
    set_items(db, user, lst, body.bookmark_ids)
    db.commit()
    return out(lst)


@router.delete("/{list_id}", status_code=204)
def delete_list(
    list_id: int,
    bookmarks: bool = False,
    user: User = Depends(security.current_user),
    db: DbSession = Depends(get_db),
):
    """Delete the list; its bookmarks stay unless `bookmarks=true`.

    With `bookmarks=true` the bookmarks (and their diary entries) are deleted too.
    """
    lst = own_list(db, user, list_id)
    ids = [i.bookmark_id for i in lst.items]  # all the user's own: set_items and accept check that
    db.delete(lst)
    db.flush()
    if bookmarks and ids:
        remove_bookmarks(db, ids)
    db.commit()


@router.get("/shared/{token}", response_model=SharedListOut)
def view_shared(token: str, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    """Any signed-in user with the link sees the list's name, owner and items (never the owner's ratings)."""
    lst = shared_list(db, token)
    return SharedListOut(name=lst.name, owner=lst.user.username, mine=lst.user_id == user.id,
                         items=[i.bookmark for i in lst.items])


@router.post("/shared/{token}/accept", response_model=ListOut, status_code=201)
def accept_shared(token: str, user: User = Depends(security.current_user), db: DbSession = Depends(get_db)):
    """Copy a shared list into my account.

    Each item becomes (or reuses) my own bookmark, in a new list I own.
    """
    source = shared_list(db, token)
    lst = BookmarkList(user_id=user.id, name=source.name, token=new_token())
    ids: list[int] = []
    for item in source.items:
        b = BookmarkIn.model_validate(item.bookmark, from_attributes=True)
        mine = find_bookmark(db, user.id, b.artist_name, b.album_name, b.song_name)
        if mine is None:
            mine = new_bookmark(user.id, b)
            db.add(mine)
            db.flush()
        ids.append(mine.id)
    lst.items = [ListItem(bookmark_id=i) for i in dict.fromkeys(ids)]
    db.add(lst)
    db.commit()
    return out(lst)
