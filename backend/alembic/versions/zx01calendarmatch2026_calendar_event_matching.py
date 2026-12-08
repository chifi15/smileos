"""calendar_events: método de vínculo, candidatos y teléfono del evento

Revision ID: zx01calendarmatch2026
Revises: zw01clinicpayments2026
Create Date: 2026-12-08 13:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "zx01calendarmatch2026"
down_revision: Union[str, None] = "zw01clinicpayments2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("calendar_events", sa.Column("match_method", sa.String(20), nullable=True))
    op.add_column("calendar_events", sa.Column("match_candidates", postgresql.JSONB(), nullable=True))
    op.add_column("calendar_events", sa.Column("event_phone", sa.String(30), nullable=True))


def downgrade() -> None:
    op.drop_column("calendar_events", "event_phone")
    op.drop_column("calendar_events", "match_candidates")
    op.drop_column("calendar_events", "match_method")
