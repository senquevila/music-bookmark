from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app import security
from app.db import get_db
from app.errors import ApiError
from app.models import Session, User
from app.schemas import LoginIn, MeOut, SignupIn

router = APIRouter()


def _key(username: str) -> str:
    return username.strip().casefold()


@router.post("/auth/signup", status_code=201)
def signup(body: SignupIn, request: Request, response: Response, db: DbSession = Depends(get_db)):
    taken = ApiError(409, "username_taken", "That username is already taken.")
    if db.scalar(select(User).where(User.username_key == _key(body.username))):
        raise taken
    user = User(
        username=body.username,
        username_key=_key(body.username),
        password_hash=security.hash_password(body.password),
    )
    db.add(user)
    try:
        db.commit()  # the UNIQUE constraint also catches a simultaneous signup
    except IntegrityError:
        db.rollback()
        raise taken from None
    security.start_session(db, user, response, request.url.scheme == "https")
    return {"username": user.username}


@router.post("/auth/login")
def login(body: LoginIn, request: Request, response: Response, db: DbSession = Depends(get_db)):
    throttle = request.app.state.throttle
    key = _key(body.username)
    if throttle.is_blocked(key):
        raise ApiError(429, "too_many_attempts", "Too many failed attempts. Try again later.")
    user = db.scalar(select(User).where(User.username_key == key))
    # An unknown username still pays for one hash check, so timing doesn't reveal it (AC8.2).
    ok = security.verify_password(user.password_hash if user else security.DUMMY_HASH, body.password)
    if not (user and ok):
        throttle.record_failure(key)
        raise ApiError(401, "invalid_credentials", "Wrong username or password.")
    throttle.reset(key)
    security.start_session(db, user, response, request.url.scheme == "https")
    return {"username": user.username}


@router.post("/auth/logout", status_code=204)
def logout(
    response: Response,
    session: Session = Depends(security.current_session),
    db: DbSession = Depends(get_db),
):
    db.delete(session)
    db.commit()
    response.delete_cookie(security.SESSION_COOKIE, path="/api")


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(security.current_user)):
    return MeOut(username=user.username)
