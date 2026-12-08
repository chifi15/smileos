"""Renombra planes: pro -> plus y clinic -> pro

Revision ID: zz01renameplans2026
Revises: zy01paypal2026
Create Date: 2026-12-08 18:00:00
"""
from typing import Sequence, Union

from alembic import op

revision: str = "zz01renameplans2026"
down_revision: Union[str, None] = "zy01paypal2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = "pl01plans2026"  # la columna clinics.plan viene de otra rama

TABLES = ("clinics", "clinic_payments")


def _rename(old_new: list[tuple[str, str]]) -> None:
    # El orden importa: primero se libera el nombre que otro plan va a ocupar.
    for table in TABLES:
        for old, new in old_new:
            op.execute(f"UPDATE {table} SET plan = '{new}' WHERE plan = '{old}'")


def upgrade() -> None:
    _rename([("pro", "plus"), ("clinic", "pro")])


def downgrade() -> None:
    _rename([("pro", "clinic"), ("plus", "pro")])
