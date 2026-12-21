import hashlib
import secrets
import time
from collections.abc import Callable
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.errors import ApiError
from app.models import Session, User, utcnow

SESSION_COOKIE = "session"
SESSION_LIFETIME = timedelta(days=30)
THROTTLE_MAX_FAILURES = 5
THROTTLE_WINDOW_SECONDS = 15 * 60

_hasher = PasswordHasher()  # Argon2id with the library defaults


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


# Verified against when the username is unknown, so both failures cost the same time (AC8.2).
DUMMY_HASH = hash_password("not-a-real-password")


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_session_token() -> tuple[str, str]:
    """Return (raw token for the cookie, SHA-256 to store)."""
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


class LoginThrottle:
    """Blocks a username after too many recent failures.

    ponytail: in-memory, single process; resets on restart. Move to a DB table if the app
    ever runs multi-process or hosted.
    """

    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self.clock = clock  # injectable so tests don't sleep
        self._failures: dict[str, list[float]] = {}

    def _recent(self, key: str) -> list[float]:
        cutoff = self.clock() - THROTTLE_WINDOW_SECONDS
        recent = [t for t in self._failures.get(key, []) if t > cutoff]
        self._failures[key] = recent
        return recent

    def is_blocked(self, key: str) -> bool:
        return len(self._recent(key)) >= THROTTLE_MAX_FAILURES

    def record_failure(self, key: str) -> None:
        self._recent(key).append(self.clock())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)


def require_json(request: Request) -> None:
    """CSRF defence with SameSite=Strict: a cross-site <form> can't send JSON."""
    has_body = request.headers.get("content-length", "0") != "0"
    is_json = request.headers.get("content-type", "").split(";")[0].strip() == "application/json"
    if request.method in ("POST", "PUT", "PATCH") and has_body and not is_json:
        raise ApiError(415, "json_required", "Requests must be sent as JSON.")


def current_session(request: Request, db: DbSession = Depends(get_db)) -> Session:
    token = request.cookies.get(SESSION_COOKIE)
    row = db.scalar(select(Session).where(Session.token_hash == hash_token(token))) if token else None
    now = utcnow()
    if row is None or row.expires_at <= now:
        raise ApiError(401, "not_authenticated", "Please log in.")
    row.expires_at = now + SESSION_LIFETIME  # sliding expiry (AC8.1)
    db.commit()
    return row


def current_user(session: Session = Depends(current_session)) -> User:
    return session.user


def start_session(db: DbSession, user: User, response, secure: bool) -> None:
    token, token_hash = new_session_token()
    db.add(Session(user_id=user.id, token_hash=token_hash, expires_at=utcnow() + SESSION_LIFETIME))
    db.commit()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        samesite="strict",
        secure=secure,
        path="/api",
    )
