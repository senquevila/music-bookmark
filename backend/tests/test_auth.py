from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import security
from app.main import create_app
from app.models import Session, utcnow
from tests.conftest import PASSWORD, make_settings, signed_up

PUBLIC = {"/api/auth/signup", "/api/auth/login"}


def signup(client, username="alice", password=PASSWORD):
    return client.post("/api/auth/signup", json={"username": username, "password": password})


def login(client, username="alice", password=PASSWORD):
    return client.post("/api/auth/login", json={"username": username, "password": password})


# --- signup (AC7.x) ---


def test_signup_sets_http_only_cookie_and_logs_in(client):
    response = signup(client)
    assert response.status_code == 201
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api" in cookie
    assert client.get("/api/me").json() == {"username": "alice"}  # AC7.4


def test_username_taken_ignoring_case(client):
    signup(client, "alice")
    response = signup(TestClient(client.app), "Alice")
    assert response.status_code == 409 and response.json()["code"] == "username_taken"


def test_short_password_rejected_with_readable_message(client):
    response = signup(client, password="x" * 11)
    assert response.status_code == 422
    assert "at least 12" in response.json()["message"]
    assert "xxxxxxxxxxx" not in response.text  # the password is never echoed


# --- guard (AC8.1, AC8.5) ---


def test_no_cookie_is_401(client):
    response = client.get("/api/me")
    assert response.status_code == 401 and response.json()["code"] == "not_authenticated"


def test_expired_session_is_rejected_and_use_extends_it(app):
    client = signed_up(app)
    with app.state.sessionmaker() as db:
        row = db.scalar(select(Session))
        row.expires_at = utcnow() + timedelta(days=1)
        db.commit()
    assert client.get("/api/me").status_code == 200
    with app.state.sessionmaker() as db:
        assert db.scalar(select(Session)).expires_at > utcnow() + timedelta(days=29)
        db.scalar(select(Session)).expires_at = utcnow() - timedelta(days=30)
        db.commit()
    assert client.get("/api/me").status_code == 401


def test_non_json_body_is_refused(app):
    client = signed_up(app)
    response = client.post("/api/bookmarks", content="album_name=x", headers={"content-type": "text/plain"})
    assert response.status_code == 415


def test_every_route_but_signup_and_login_needs_a_cookie(app):
    # The route table comes from the OpenAPI schema, so routes added later are covered too.
    checked = 0
    for path, methods in app.openapi()["paths"].items():
        if path in PUBLIC:
            continue
        for method in methods:
            url = path.replace("{bookmark_id}", "1")
            response = TestClient(app).request(method, url, json={} if method in ("post", "put") else None)
            assert response.status_code == 401, (method, path)
            checked += 1
    assert checked >= 3


# --- login (AC8.1-8.4) ---


def test_login_works_and_survives_a_new_app_instance(tmp_path):
    settings = make_settings(f"sqlite:///{tmp_path / 'db.sqlite'}")
    with TestClient(create_app(settings, frontend_dir=None)) as first:
        signup(first)
        cookie = first.cookies["session"]
    with TestClient(create_app(settings, frontend_dir=None)) as second:
        second.cookies.set("session", cookie, path="/api")
        assert second.get("/api/me").status_code == 200
        assert login(TestClient(second.app)).status_code == 200


def test_unknown_user_and_wrong_password_look_identical(client):
    signup(client)
    wrong = login(TestClient(client.app), password="not the password")
    unknown = login(TestClient(client.app), username="nobody")
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())
    assert wrong.status_code == 401


def test_unknown_user_still_runs_a_password_check(client, monkeypatch):
    calls = []
    real = security.verify_password
    monkeypatch.setattr(security, "verify_password", lambda h, p: calls.append(h) or real(h, p))
    login(client, username="nobody")
    assert calls == [security.DUMMY_HASH]


# --- throttle (AC8.3) ---


def test_throttle_blocks_after_five_failures_then_recovers(client):
    signup(client)
    now = [0.0]
    client.app.state.throttle.clock = lambda: now[0]
    other = TestClient(client.app)
    for _ in range(5):
        assert login(other, password="wrong password!!").status_code == 401
    blocked = login(other)  # correct password is blocked too
    assert blocked.status_code == 429 and blocked.json()["code"] == "too_many_attempts"
    now[0] += 15 * 60 + 1
    assert login(other).status_code == 200


def test_success_resets_the_failure_count(client):
    signup(client)
    other = TestClient(client.app)
    for _ in range(4):
        login(other, password="wrong password!!")
    assert login(other).status_code == 200
    for _ in range(4):
        login(other, password="wrong password!!")
    assert login(other).status_code == 200


# --- logout (AC8.4) ---


def test_logout_ends_the_session(client):
    signup(client)
    cookie = client.cookies["session"]
    assert client.post("/api/auth/logout").status_code == 204
    replay = TestClient(client.app)
    replay.cookies.set("session", cookie, path="/api")
    assert replay.get("/api/me").status_code == 401


def test_rename_updates_the_name_and_refuses_taken_ones(app):
    alice, bobby = signed_up(app, "alice"), signed_up(app, "bobby")
    assert alice.put("/api/me", json={"username": "Alicia"}).json() == {"username": "Alicia"}
    assert alice.get("/api/me").json() == {"username": "Alicia"}
    assert bobby.put("/api/me", json={"username": " alicia "}).status_code == 422  # spaces aren't allowed
    assert bobby.put("/api/me", json={"username": "ALICIA"}).status_code == 409
    assert alice.put("/api/me", json={"username": "alicia"}).status_code == 200  # own name, other case


def test_password_change_needs_the_current_one_and_signs_other_devices_out(app):
    here = signed_up(app, "alice")
    elsewhere = TestClient(app)

    def login(client, password):
        return client.post("/api/auth/login", json={"username": "alice", "password": password}).status_code

    def change(current, new):
        body = {"current_password": current, "new_password": new}
        return here.put("/api/me/password", json=body).status_code

    new = "another long password"
    assert login(elsewhere, PASSWORD) == 200
    assert change("nope", new) == 403
    assert change(PASSWORD, "short") == 422
    assert change(PASSWORD, new) == 204
    assert here.get("/api/me").status_code == 200 and elsewhere.get("/api/me").status_code == 401
    assert login(TestClient(app), PASSWORD) == 401
    assert login(TestClient(app), new) == 200
