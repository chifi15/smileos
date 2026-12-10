"""add match_method / match_confidence to appointments

Revision ID: zz07apptmatch2026
Revises: zz06appointmentsource2026
Create Date: 2026-12-09
"""
from alembic import op
import sqlalchemy as sa

revision = "zz07apptmatch2026"
down_revision = "zz06appointmentsource2026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("appointments", sa.Column("match_method", sa.String(20), nullable=True))
    op.add_column("appointments", sa.Column("match_confidence", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("appointments", "match_confidence")
    op.drop_column("appointments", "match_method")
