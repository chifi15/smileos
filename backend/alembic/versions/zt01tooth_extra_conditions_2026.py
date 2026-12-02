"""odontogram_teeth.extra_conditions: varios diagnósticos por pieza

Revision ID: zt01toothextraconds2026
Revises: zs01plansortorder2026
Create Date: 2026-12-02 16:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zt01toothextraconds2026"
down_revision: Union[str, None] = "zs01plansortorder2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("odontogram_teeth", sa.Column("extra_conditions", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("odontogram_teeth", "extra_conditions")
