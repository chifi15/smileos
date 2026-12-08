"""PayPal: suscripción de la clínica y registro de avisos procesados

Revision ID: zy01paypal2026
Revises: zx01calendarmatch2026
Create Date: 2026-12-08 16:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "zy01paypal2026"
down_revision: Union[str, None] = "zx01calendarmatch2026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("clinics", sa.Column("paypal_subscription_id", sa.String(64), nullable=True))
    op.create_index("ix_clinics_paypal_subscription_id", "clinics", ["paypal_subscription_id"])
    op.create_table(
        "paypal_events",
        sa.Column("event_id", sa.String(64), primary_key=True),
        sa.Column("event_type", sa.String(80), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("paypal_events")
    op.drop_index("ix_clinics_paypal_subscription_id", table_name="clinics")
    op.drop_column("clinics", "paypal_subscription_id")
