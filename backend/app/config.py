from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DATABASE_URL = "sqlite:///./music_bookmark.db"


class Settings(BaseSettings):
    """Env vars (or a git-ignored .env, loaded only by the running app). All optional."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = DEFAULT_DATABASE_URL
    # Email or URL that identifies you to MusicBrainz, as its usage rules ask. Optional.
    musicbrainz_contact: str = ""
