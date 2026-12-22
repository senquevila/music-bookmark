import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.musicbrainz import RateLimiter

PASSWORD = "correct horse battery"


def make_settings(database_url: str = "sqlite://", contact: str = "") -> Settings:
    return Settings(database_url=database_url, musicbrainz_contact=contact, _env_file=None)


class FakeClock:
    """Time that only moves when the rate limiter 'sleeps', so tests never really wait."""

    def __init__(self):
        self.now = 0.0
        self.sleeps: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds


class FakeMusicBrainz:
    """Stands in for MusicBrainz: tests set the reply, and every request received is recorded."""

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.reply({})

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        result = self._handler(request)
        if isinstance(result, Exception):
            raise result
        return result

    def reply(self, payload, status: int = 200):
        self._handler = lambda request: httpx.Response(status, json=payload)

    def reply_raw(self, text: str, status: int = 200):
        self._handler = lambda request: httpx.Response(status, text=text)

    def fail(self, exc: Exception):
        self._handler = lambda request: exc

    def reply_with(self, handler):
        self._handler = handler


@pytest.fixture
def fake_musicbrainz() -> FakeMusicBrainz:
    return FakeMusicBrainz()


@pytest.fixture
def fake_deezer() -> FakeMusicBrainz:
    fake = FakeMusicBrainz()  # same recorder; by default Deezer is "down", so MusicBrainz answers
    fake.fail(httpx.ConnectError("down"))
    return fake


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def limiter(clock) -> RateLimiter:
    return RateLimiter(clock=clock, sleep=clock.sleep)


@pytest.fixture
def app(fake_musicbrainz, fake_deezer, limiter):
    app = create_app(make_settings(), httpx.MockTransport(fake_musicbrainz), limiter, frontend_dir=None, deezer_transport=httpx.MockTransport(fake_deezer))
    with TestClient(app):  # keeps the lifespan (tables, MusicBrainz client) running for the test
        yield app


@pytest.fixture
def client(app) -> TestClient:
    return TestClient(app)


def signed_up(app, username: str = "alice") -> TestClient:
    """A new client (its own cookie jar) with a fresh account, logged in."""
    new = TestClient(app)
    response = new.post("/api/auth/signup", json={"username": username, "password": PASSWORD})
    assert response.status_code == 201, response.text
    return new


@pytest.fixture
def anyio_backend():
    return "asyncio"
