"""add source to appointments (online / manual)

Revision ID: zz06appointmentsource2026
Revises: zz05availableuntil2026
Create Date: 2026-12-09
"""
from alembic import op
import sqlalchemy as sa

revision = "zz06appointmentsource2026"
down_revision = "zz05availableuntil2026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "appointments",
        sa.Column("source", sa.String(20), nullable=False, server_default="manual"),
    )
    # Las reservas online anteriores son las citas con teléfono de invitado
    op.execute("UPDATE appointments SET source = 'online' WHERE guest_phone IS NOT NULL AND guest_phone <> ''")


def downgrade() -> None:
    op.drop_column("appointments", "source")
