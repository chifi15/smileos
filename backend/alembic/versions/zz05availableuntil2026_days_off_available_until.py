"""add available_until to clinic_holidays and user_days_off

Revision ID: zz05availableuntil2026
Revises: zz04supporthide2026
Create Date: 2026-12-09
"""
from alembic import op
import sqlalchemy as sa

revision = "zz05availableuntil2026"
down_revision = "zz04supporthide2026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("clinic_holidays", sa.Column("available_until", sa.Time(), nullable=True))
    op.add_column("user_days_off", sa.Column("available_until", sa.Time(), nullable=True))


def downgrade() -> None:
    op.drop_column("user_days_off", "available_until")
    op.drop_column("clinic_holidays", "available_until")
