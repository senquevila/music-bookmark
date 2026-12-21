from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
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
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
