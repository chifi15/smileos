"""patients: ampliar columnas de teléfono a 100 caracteres (permiten texto)

Revision ID: zv01patientphones2026
Revises: zu01feemultiplier2026
Create Date: 2026-12-08 11:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zv01patientphones2026"
down_revision: Union[str, None] = "zu01feemultiplier2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COLS = ("phone", "phone_secondary", "emergency_contact_phone")


def upgrade() -> None:
    for c in COLS:
        op.alter_column("patients", c, type_=sa.String(100), existing_type=sa.String(20), existing_nullable=True)


def downgrade() -> None:
    for c in COLS:
        op.alter_column("patients", c, type_=sa.String(20), existing_type=sa.String(100), existing_nullable=True)
