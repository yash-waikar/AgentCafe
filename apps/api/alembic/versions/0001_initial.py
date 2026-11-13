"""initial schema

Revision ID: 0001
Revises:
"""

from alembic import op
from app.models import Base

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # v0: create tables from the current model metadata (includes JSONB on Postgres).
    # Later migrations should be explicit op.* statements.
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    Base.metadata.create_all(op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(op.get_bind())
