from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Tag = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=30)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


Username = Annotated[str, Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")]
NewPassword = Annotated[str, Field(min_length=12, max_length=256)]


class SignupIn(BaseModel):
    username: Username
    password: NewPassword


class UsernameIn(BaseModel):
    username: Username


class PasswordChangeIn(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: NewPassword


class LoginIn(BaseModel):
    # Loose limits: only cap the size so huge input can't slow hashing down.
    username: str = Field(max_length=64)
    password: str = Field(max_length=256)


class MeOut(BaseModel):
    username: str


class BookmarkIn(BaseModel):
    album_name: Name
    artist_name: Name
    song_name: Name | None = None
    release_date: str | None = Field(default=None, max_length=10)
    cover_url: str | None = Field(default=None, max_length=2000)
    mbid: str | None = Field(default=None, max_length=100)

    @field_validator("cover_url")
    @classmethod
    def https_only(cls, v: str | None) -> str | None:
        if v and not v.startswith("https://"):
            raise ValueError("must be an https URL")
        return v or None


class BookmarkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    album_name: str
    artist_name: str
    song_name: str | None
    release_date: str | None
    cover_url: str | None
    mbid: str | None
    vote: int
    pinned: bool
    created_at: datetime


class VoteIn(BaseModel):
    vote: int = Field(ge=0, le=5)  # stars; 0 = unrated


class PinIn(BaseModel):
    pinned: bool


class LogIn(BaseModel):
    logged_on: date
    review: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None
    tags: list[Tag] = Field(default=[], max_length=10)
    liked: bool = False
    # stars given while logging; also becomes the bookmark's rating
    vote: int | None = Field(default=None, ge=0, le=5)

    @field_validator("tags")
    @classmethod
    def dedupe(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(v))

    @field_validator("logged_on")
    @classmethod
    def not_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("can't log a day that hasn't happened")
        return v


class DiaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    logged_on: date
    review: str | None
    tags: list[str]
    liked: bool
    vote: int
    bookmark: BookmarkOut


class AlbumResultOut(BaseModel):
    name: str
    artist: str
    cover_url: str
    mbid: str
    kind: str = "studio"
    release_date: str = ""
    song: str = ""
    bookmark_id: int | None = None


class TrackOut(BaseModel):
    name: str
    duration: int | None


class AlbumInfoOut(AlbumResultOut):
    tracks: list[TrackOut]


class BackupBookmark(BookmarkIn):
    id: int  # only to link diary entries; restore assigns new ids
    vote: int = Field(default=0, ge=0, le=5)
    pinned: bool = False
    created_at: datetime | None = None


class BackupEntry(LogIn):
    bookmark_id: int


class ListIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    bookmark_ids: list[int] = Field(default=[], max_length=10_000)


class ListOut(BaseModel):
    id: int
    name: str
    token: str
    items: list[BookmarkOut]


class SharedItemOut(BaseModel):
    """A shared list's item: what the bookmark is, without the owner's rating or ids."""

    model_config = ConfigDict(from_attributes=True)

    album_name: str
    artist_name: str
    song_name: str | None
    release_date: str | None
    cover_url: str | None
    mbid: str | None


class SharedListOut(BaseModel):
    name: str
    owner: str
    mine: bool
    items: list[SharedItemOut]


class BackupList(ListIn):
    pass


class BackupFile(BaseModel):
    version: Literal[1]
    lists: list[BackupList] = Field(default=[], max_length=10_000)  # absent in backups made before lists
    bookmarks: list[BackupBookmark] = Field(max_length=100_000)
    diary: list[BackupEntry] = Field(max_length=1_000_000)
