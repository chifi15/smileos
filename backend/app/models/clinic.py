import uuid
from datetime import time, datetime, date as date_type
from decimal import Decimal
import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy import String, Boolean, Integer, SmallInteger, Time, Date, DateTime, ForeignKey, UniqueConstraint, Numeric, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base
from app.models.base import UUIDMixin, TimestampMixin


class Clinic(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "clinics"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    plan: Mapped[str] = mapped_column(String(20), default="free", nullable=False, server_default="free")
    plan_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    paypal_subscription_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)

    # Relaciones
    settings: Mapped["ClinicSettings"] = relationship(back_populates="clinic", uselist=False)
    working_hours: Mapped[list["WorkingHours"]] = relationship(back_populates="clinic")
    holidays: Mapped[list["ClinicHoliday"]] = relationship(back_populates="clinic")


class ClinicSettings(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "clinic_settings"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id"), unique=True, nullable=False
    )

    # Información básica
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    legal_name: Mapped[str | None] = mapped_column(String(200))
    tax_id: Mapped[str | None] = mapped_column(String(50))
    logo_storage_path: Mapped[str | None] = mapped_column(String(500))

    # Contacto
    phone: Mapped[str | None] = mapped_column(String(20))
    email: Mapped[str | None] = mapped_column(String(255))
    website: Mapped[str | None] = mapped_column(String(255))
    address_line1: Mapped[str | None] = mapped_column(String(255))
    address_line2: Mapped[str | None] = mapped_column(String(255))
    city: Mapped[str | None] = mapped_column(String(100))
    country: Mapped[str] = mapped_column(String(2), default="NI", nullable=False)

    # Operaciones
    default_appointment_duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    appointment_slot_size_minutes: Mapped[int] = mapped_column(Integer, default=15, nullable=False)

    # Financiero
    currency_code: Mapped[str] = mapped_column(String(3), default="NIO", nullable=False)
    currency_symbol: Mapped[str] = mapped_column(String(5), default="C$", nullable=False)
    usd_exchange_rate: Mapped[Decimal] = mapped_column(Numeric(10, 4), default=Decimal("37.0"), nullable=False, server_default="37.0")

    # v0.2
    whatsapp_reminder_hours_before: Mapped[int | None] = mapped_column(Integer, default=24)

    # Google Calendar iCal sync
    ical_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    calendar_last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Google Calendar OAuth
    google_refresh_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    google_calendar_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_sync_token: Mapped[str | None] = mapped_column(Text, nullable=True)

    ui_preferences: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    booking_appointment_types: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    features: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default=sa.text("'[]'::jsonb"))

    clinic: Mapped["Clinic"] = relationship(back_populates="settings")


class WorkingHours(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "working_hours"
    __table_args__ = (UniqueConstraint("clinic_id", "day_of_week"),)

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False
    )
    day_of_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0=Dom...6=Sáb
    is_working_day: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    morning_open: Mapped[time | None] = mapped_column(Time)
    morning_close: Mapped[time | None] = mapped_column(Time)
    afternoon_open: Mapped[time | None] = mapped_column(Time)
    afternoon_close: Mapped[time | None] = mapped_column(Time)

    clinic: Mapped["Clinic"] = relationship(back_populates="working_hours")


class ClinicHoliday(UUIDMixin, Base):
    __tablename__ = "clinic_holidays"
    __table_args__ = (UniqueConstraint("clinic_id", "date"),)

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False
    )
    date: Mapped[Date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(String(200))
    # Si se define, la clínica atiende ese día solo hasta esta hora (null = día completo bloqueado)
    available_until: Mapped[time | None] = mapped_column(Time, nullable=True)

    from datetime import datetime
    created_at: Mapped[datetime] = mapped_column(
        nullable=False, server_default="now()"
    )

    clinic: Mapped["Clinic"] = relationship(back_populates="holidays")


class UserDayOff(UUIDMixin, Base):
    __tablename__ = "user_days_off"
    __table_args__ = (UniqueConstraint("user_id", "date"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False
    )
    date: Mapped[date_type] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(String(200))
    # Si se define, el doctor atiende ese día solo hasta esta hora (null = día completo libre)
    available_until: Mapped[time | None] = mapped_column(Time, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default="now()"
    )


class ClinicPayment(UUIDMixin, TimestampMixin, Base):
    """Pago de suscripción registrado a mano por el administrador de la plataforma."""
    __tablename__ = "clinic_payments"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True
    )
    plan: Mapped[str] = mapped_column(String(20), nullable=False)
    months: Mapped[int] = mapped_column(Integer, nullable=False)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    method: Mapped[str | None] = mapped_column(String(50))
    note: Mapped[str | None] = mapped_column(Text)
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PayPalEvent(Base):
    """Avisos de PayPal ya procesados (evita aplicar dos veces el mismo pago)."""
    __tablename__ = "paypal_events"

    event_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False)
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class SupportMessage(UUIDMixin, Base):
    """Mensaje del chat de soporte entre una clínica y el administrador de la plataforma."""
    __tablename__ = "support_messages"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    sender: Mapped[str] = mapped_column(String(10), nullable=False)  # "clinic" | "admin"
    kind: Mapped[str] = mapped_column(String(20), nullable=False)  # ayuda | peticion | problema | respuesta
    body: Mapped[str] = mapped_column(Text, nullable=False)
    read_by_admin: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=sa.false())
    read_by_clinic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=sa.false())
    # La clínica "borra" la conversación de su pantalla; el administrador conserva el historial
    hidden_by_clinic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=sa.false())
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
