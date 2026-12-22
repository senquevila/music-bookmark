"""Baseline: the schema as it was when migrations were introduced.

Idempotent on purpose. A fresh database gets every table; a database made by the old
`create_all` + hand-written ALTERs already has them, and only gets what it lacks.

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def late(table: str) -> list[sa.Column]:
    """Columns added after a table's first release, which old databases may lack."""
    return {
        "bookmarks": [
            sa.Column("song_name", sa.String()),
            sa.Column("release_date", sa.String()),
            sa.Column("vote", sa.Integer(), nullable=False, server_default="0"),
        ],
        "log_entries": [
            sa.Column("tags", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("liked", sa.Boolean(), nullable=False, server_default="0"),
        ],
    }[table]


def upgrade() -> None:
    have = set(sa.inspect(op.get_bind()).get_table_names())

    if "users" not in have:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("username", sa.String(), nullable=False),
            sa.Column("username_key", sa.String(), nullable=False, unique=True),
            sa.Column("password_hash", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
    if "sessions" not in have:
        op.create_table(
            "sessions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(), nullable=False, unique=True),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
        )
    if "bookmarks" not in have:
        op.create_table(
            "bookmarks",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("album_name", sa.String(), nullable=False),
            sa.Column("artist_name", sa.String(), nullable=False),
            sa.Column("album_key", sa.String(), nullable=False),
            sa.Column("artist_key", sa.String(), nullable=False),
            sa.Column("cover_url", sa.String()),
            sa.Column("mbid", sa.String()),
            *late("bookmarks"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("user_id", "artist_key", "album_key"),
        )
    if "log_entries" not in have:
        op.create_table(
            "log_entries",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column(
                "bookmark_id", sa.Integer(), sa.ForeignKey("bookmarks.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column("logged_on", sa.Date(), nullable=False),
            sa.Column("review", sa.String()),
            *late("log_entries"),
            sa.Column("vote", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    for table in have & {
        "bookmarks",
        "log_entries",
    }:  # tables that predate this migration: add what they lack
        existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
        for column in late(table):
            if column.name not in existing:
                op.add_column(table, column)


def downgrade() -> None:
    raise NotImplementedError("The baseline can't be undone: it would drop every user's data.")
