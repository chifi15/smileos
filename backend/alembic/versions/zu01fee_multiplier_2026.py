"""finance_transactions.fee_multiplier: multiplicador libre de honorarios y costos fijos

Revision ID: zu01feemultiplier2026
Revises: zt01toothextraconds2026
Create Date: 2026-12-02 17:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zu01feemultiplier2026"
down_revision: Union[str, None] = "zt01toothextraconds2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("finance_transactions", sa.Column("fee_multiplier", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("finance_transactions", "fee_multiplier")
