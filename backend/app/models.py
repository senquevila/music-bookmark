from datetime import UTC, date, datetime

from sqlalchemy import JSON, Date, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator):
    """SQLite drops time zones; store naive UTC and hand back aware UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return value.astimezone(UTC).replace(tzinfo=None) if value else value

    def process_result_value(self, value, dialect):
        return value.replace(tzinfo=UTC) if value else value


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str]  # as typed, for display
    username_key: Mapped[str] = mapped_column(String, unique=True)  # strip().casefold()
    password_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    token_hash: Mapped[str] = mapped_column(String, unique=True)  # SHA-256; raw token never stored
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)

    user: Mapped[User] = relationship()


class Bookmark(Base):
    __tablename__ = "bookmarks"
    __table_args__ = (UniqueConstraint("user_id", "artist_key", "album_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    album_name: Mapped[str]
    artist_name: Mapped[str]
    album_key: Mapped[str]  # album_name.strip().casefold()
    artist_key: Mapped[str]
    cover_url: Mapped[str | None]
    mbid: Mapped[str | None]
    song_name: Mapped[str | None]  # set for song bookmarks; album_name is then the song's album
    release_date: Mapped[str | None]  # the album's date, "1979-11-30" or "1979"
    vote: Mapped[int] = mapped_column(default=0, server_default="0")  # stars, 0 (unrated) to 5
    pinned: Mapped[bool] = mapped_column(default=False, server_default="0")  # "listening now", shown first
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class LogEntry(Base):
    """One diary line: the user listened to a bookmark on a day (the same album can be logged many times)."""

    __tablename__ = "log_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    bookmark_id: Mapped[int] = mapped_column(ForeignKey("bookmarks.id", ondelete="CASCADE"))
    logged_on: Mapped[date] = mapped_column(Date)
    review: Mapped[str | None]
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    liked: Mapped[bool] = mapped_column(default=False)
    vote: Mapped[int] = mapped_column(default=0)  # the bookmark's stars when it was logged
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)

    bookmark: Mapped[Bookmark] = relationship()


class BookmarkList(Base):
    """A named group of the owner's bookmarks; anyone with its token can view it and copy it."""

    __tablename__ = "lists"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str]
    token: Mapped[str] = mapped_column(String, unique=True)  # the share link's secret part
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)

    user: Mapped[User] = relationship()
    items: Mapped[list["ListItem"]] = relationship(cascade="all, delete-orphan", order_by="ListItem.id")


class ListItem(Base):
    __tablename__ = "list_items"
    __table_args__ = (UniqueConstraint("list_id", "bookmark_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    list_id: Mapped[int] = mapped_column(ForeignKey("lists.id", ondelete="CASCADE"))
    bookmark_id: Mapped[int] = mapped_column(ForeignKey("bookmarks.id", ondelete="CASCADE"))

    bookmark: Mapped[Bookmark] = relationship()
