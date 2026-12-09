"""Soporte: la clínica puede borrar la conversación de su pantalla

Revision ID: zz04supporthide2026
Revises: zz03support2026
Create Date: 2026-12-08 19:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zz04supporthide2026"
down_revision: Union[str, None] = "zz03support2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("support_messages", sa.Column("hidden_by_clinic", sa.Boolean, nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("support_messages", "hidden_by_clinic")
