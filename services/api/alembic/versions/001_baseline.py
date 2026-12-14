"""Baseline schema (idempotent with prior Prisma DDL).

Revision ID: 001_baseline
"""

from alembic import op

revision = "001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Schema is applied via scripts/bootstrap_db.py (create_all + enums).
    # This revision exists so alembic history is tracked.
    pass


def downgrade() -> None:
    pass
