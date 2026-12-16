"""finance_transactions.fee_multiplier: permitir decimales (p. ej. 1.5)

Revision ID: zz08feemultfloat2026
Revises: zz07apptmatch2026
Create Date: 2026-12-16 16:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zz08feemultfloat2026"
down_revision: Union[str, None] = "zz07apptmatch2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("finance_transactions", "fee_multiplier",
                    existing_type=sa.Integer(), type_=sa.Float(), existing_nullable=True)


def downgrade() -> None:
    op.alter_column("finance_transactions", "fee_multiplier",
                    existing_type=sa.Float(), type_=sa.Integer(), existing_nullable=True,
                    postgresql_using="round(fee_multiplier)::integer")
