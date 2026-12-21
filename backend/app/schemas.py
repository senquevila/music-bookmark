from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class SignupIn(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=12, max_length=256)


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
    created_at: datetime


class VoteIn(BaseModel):
    vote: int = Field(ge=0, le=5)  # stars; 0 = unrated


class AlbumResultOut(BaseModel):
    name: str
    artist: str
    cover_url: str
    mbid: str
    kind: str = "studio"
    release_date: str = ""
    song: str = ""


class TrackOut(BaseModel):
    name: str
    duration: int | None


class AlbumInfoOut(AlbumResultOut):
    tracks: list[TrackOut]
    bookmark_id: int | None
