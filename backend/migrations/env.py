from alembic import context

from app.config import Settings
from app.db import make_engine
from app.models import Base

config = context.config


def run(connection) -> None:
    # render_as_batch: SQLite can't ALTER most things, so Alembic rebuilds the table instead.
    context.configure(connection=connection, target_metadata=Base.metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()


# The app passes its own connection (so tests and the in-memory database work); the CLI builds one.
if (connection := config.attributes.get("connection")) is not None:
    run(connection)
else:
    engine = make_engine(Settings().database_url)
    with engine.connect() as connection:
        run(connection)
        connection.commit()
    engine.dispose()
