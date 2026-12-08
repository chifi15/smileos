"""Renombra planes: pro -> ultra y plus -> pro

Revision ID: zz02ultra2026
Revises: zz01renameplans2026
Create Date: 2026-12-08 18:30:00
"""
from typing import Sequence, Union

from alembic import op

revision: str = "zz02ultra2026"
down_revision: Union[str, None] = "zz01renameplans2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = ("clinics", "clinic_payments")


def _rename(old_new: list[tuple[str, str]]) -> None:
    # El orden importa: primero se libera el nombre que otro plan va a ocupar.
    for table in TABLES:
        for old, new in old_new:
            op.execute(f"UPDATE {table} SET plan = '{new}' WHERE plan = '{old}'")


def upgrade() -> None:
    _rename([("pro", "ultra"), ("plus", "pro")])


def downgrade() -> None:
    _rename([("pro", "plus"), ("ultra", "pro")])
