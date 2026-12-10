import uuid
from datetime import datetime, timedelta, timezone, date, time
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, func, text
from sqlalchemy.orm import selectinload

from app.models.appointment import Appointment
from app.models.patient import Patient
from app.models.clinic import WorkingHours, ClinicHoliday, UserDayOff
from app.schemas.appointment import AppointmentCreate, AppointmentUpdate
from app.core.exceptions import NotFoundError, ValidationError, ConflictError
from app.services.rewards_service import accrue_appointment_rewards

CLINIC_TZ = ZoneInfo("America/Managua")

# Transiciones válidas de la máquina de estados
VALID_TRANSITIONS: dict[str, list[str]] = {
    "scheduled":   ["confirmed", "in_progress", "cancelled", "no_show"],
    "confirmed":   ["in_progress", "cancelled", "no_show"],
    "in_progress": ["completed"],
    "completed":   [],
    "cancelled":   [],
    "no_show":     [],
}


def _end_time(start: datetime, duration: int) -> datetime:
    return start + timedelta(minutes=duration)


async def _validate_slot(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    dentist_id: uuid.UUID,
    scheduled_at: datetime,
    duration_minutes: int,
    exclude_id: uuid.UUID | None = None,
) -> None:
    """Valida horario de trabajo, festivos y solapamiento de citas."""
    local_dt = scheduled_at.astimezone(CLINIC_TZ)
    appt_date = local_dt.date()

    # 1. Día festivo de clínica
    holiday = await db.scalar(
        select(ClinicHoliday).where(
            ClinicHoliday.clinic_id == clinic_id,
            ClinicHoliday.date == appt_date,
        )
    )
    appt_end_local = (local_dt + timedelta(minutes=duration_minutes)).time()
    if holiday and (holiday.available_until is None or appt_end_local > holiday.available_until):
        if holiday.available_until is None:
            raise ValidationError(f"El {appt_date} es día festivo: {holiday.description or 'Día no laborable'}.")
        raise ValidationError(
            f"El {appt_date} la clínica solo atiende hasta las {holiday.available_until.strftime('%H:%M')}."
        )

    # 1b. Día libre del doctor
    doctor_day_off = await db.scalar(
        select(UserDayOff).where(
            UserDayOff.user_id == dentist_id,
            UserDayOff.date == appt_date,
        )
    )
    if doctor_day_off:
        if doctor_day_off.available_until is None:
            raise ValidationError(
                f"El doctor no está disponible el {appt_date}"
                + (f": {doctor_day_off.description}" if doctor_day_off.description else ".")
            )
        if appt_end_local > doctor_day_off.available_until:
            raise ValidationError(
                f"El doctor el {appt_date} solo atiende hasta las "
                f"{doctor_day_off.available_until.strftime('%H:%M')}."
            )

    # 2. Solapamiento con otras citas del mismo dentista
    end_at = _end_time(scheduled_at, duration_minutes)
    # Solapamiento: existing_start < new_end AND existing_end > new_start
    # make_interval(years, months, weeks, days, hours, mins) — posicional
    existing_end = Appointment.scheduled_at + func.make_interval(
        0, 0, 0, 0, 0, Appointment.duration_minutes
    )
    overlap_q = select(Appointment).where(
        Appointment.clinic_id == clinic_id,
        Appointment.dentist_id == dentist_id,
        Appointment.status.not_in(["cancelled", "no_show"]),
        Appointment.scheduled_at < end_at,
        existing_end > scheduled_at,
        Appointment.deleted_at.is_(None),
    )
    if exclude_id:
        overlap_q = overlap_q.where(Appointment.id != exclude_id)

    overlapping = await db.scalar(overlap_q)
    if overlapping:
        raise ConflictError("El dentista ya tiene una cita en ese horario.")


def _load_options():
    return [
        selectinload(Appointment.patient).selectinload(Patient.rewards_account),
        selectinload(Appointment.dentist),
        selectinload(Appointment.created_by),
    ]


async def get_appointment(
    db: AsyncSession, clinic_id: uuid.UUID, appointment_id: uuid.UUID
) -> Appointment:
    result = await db.execute(
        select(Appointment)
        .options(*_load_options())
        .where(
            Appointment.id == appointment_id,
            Appointment.clinic_id == clinic_id,
            Appointment.deleted_at.is_(None),
        )
    )
    appt = result.scalar_one_or_none()
    if not appt:
        raise NotFoundError("Cita")
    return appt


async def create_appointment(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    created_by_id: uuid.UUID,
    data: AppointmentCreate,
) -> Appointment:
    # Normalizar a UTC con timezone info
    scheduled_at = data.scheduled_at
    if scheduled_at.tzinfo is None:
        scheduled_at = scheduled_at.replace(tzinfo=CLINIC_TZ)
    scheduled_at = scheduled_at.astimezone(timezone.utc)

    from app.core.tenancy import ensure_in_clinic
    from app.models.patient import Patient
    from app.models.user import User
    await ensure_in_clinic(db, Patient, data.patient_id, clinic_id, "Paciente")
    await ensure_in_clinic(db, User, data.dentist_id, clinic_id, "Doctor")
    await _validate_slot(db, clinic_id, data.dentist_id, scheduled_at, data.duration_minutes)

    # Si no se eligió un color, usar el color asignado al doctor
    color_id = data.gcal_color_id
    if not color_id:
        dentist = await db.get(User, data.dentist_id)
        color_id = dentist.gcal_color_id if dentist else None

    appt = Appointment(
        clinic_id=clinic_id,
        patient_id=data.patient_id,
        guest_name=data.guest_name,
        dentist_id=data.dentist_id,
        created_by_id=created_by_id,
        scheduled_at=scheduled_at,
        duration_minutes=data.duration_minutes,
        appointment_type=data.appointment_type,
        status="scheduled",
        reason=data.reason,
        notes=data.notes,
        gcal_color_id=color_id,
    )
    db.add(appt)
    await db.flush()
    return await get_appointment(db, clinic_id, appt.id)


async def update_appointment(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    appointment_id: uuid.UUID,
    data: AppointmentUpdate,
) -> Appointment:
    appt = await get_appointment(db, clinic_id, appointment_id)
    if appt.status not in ("scheduled", "confirmed"):
        raise ValidationError("Solo se pueden editar citas en estado 'programada' o 'confirmada'.")

    update_data = data.model_dump(exclude_unset=True)

    if update_data.get("dentist_id") is not None:
        from app.core.tenancy import ensure_in_clinic
        from app.models.user import User
        await ensure_in_clinic(db, User, update_data["dentist_id"], clinic_id, "Doctor")
    if update_data.get("patient_id") is not None:
        from app.core.tenancy import ensure_in_clinic
        from app.models.patient import Patient
        await ensure_in_clinic(db, Patient, update_data["patient_id"], clinic_id, "Paciente")

    scheduled_at = update_data.get("scheduled_at", appt.scheduled_at)
    duration = update_data.get("duration_minutes", appt.duration_minutes)
    dentist_id = update_data.get("dentist_id", appt.dentist_id)

    if "scheduled_at" in update_data or "duration_minutes" in update_data or "dentist_id" in update_data:
        if isinstance(scheduled_at, datetime) and scheduled_at.tzinfo is None:
            scheduled_at = scheduled_at.replace(tzinfo=CLINIC_TZ)
        await _validate_slot(db, clinic_id, dentist_id, scheduled_at, duration, exclude_id=appointment_id)

    for field, value in update_data.items():
        setattr(appt, field, value)
    if update_data.get("patient_id") is not None:
        appt.match_method = "manual"
        appt.match_confidence = 1.0

    await db.flush()
    return await get_appointment(db, clinic_id, appointment_id)


async def _transition(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    appointment_id: uuid.UUID,
    new_status: str,
    **extra_fields,
) -> Appointment:
    appt = await get_appointment(db, clinic_id, appointment_id)
    if new_status not in VALID_TRANSITIONS.get(appt.status, []):
        raise ValidationError(
            f"No se puede pasar de '{appt.status}' a '{new_status}'."
        )
    appt.status = new_status
    for field, value in extra_fields.items():
        setattr(appt, field, value)
    await db.flush()
    return await get_appointment(db, clinic_id, appointment_id)


async def confirm_appointment(
    db: AsyncSession, clinic_id: uuid.UUID, appointment_id: uuid.UUID
) -> Appointment:
    return await _transition(
        db, clinic_id, appointment_id, "confirmed",
        confirmed_at=datetime.now(timezone.utc),
    )


async def start_appointment(
    db: AsyncSession, clinic_id: uuid.UUID, appointment_id: uuid.UUID
) -> Appointment:
    return await _transition(
        db, clinic_id, appointment_id, "in_progress",
        started_at=datetime.now(timezone.utc),
    )


async def complete_appointment(
    db: AsyncSession, clinic_id: uuid.UUID, appointment_id: uuid.UUID
) -> Appointment:
    completed_at = datetime.now(timezone.utc)
    appt = await _transition(
        db, clinic_id, appointment_id, "completed",
        completed_at=completed_at,
    )
    # Acumular puntos Smile Rewards
    await accrue_appointment_rewards(
        db,
        clinic_id=clinic_id,
        patient_id=appt.patient_id,
        appointment_id=appt.id,
        appointment_type=appt.appointment_type,
        completed_at=completed_at,
    )
    await db.flush()
    return await get_appointment(db, clinic_id, appointment_id)


async def no_show_appointment(
    db: AsyncSession, clinic_id: uuid.UUID, appointment_id: uuid.UUID
) -> Appointment:
    return await _transition(db, clinic_id, appointment_id, "no_show")


async def cancel_appointment(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    appointment_id: uuid.UUID,
    cancellation_reason: str | None,
) -> Appointment:
    return await _transition(
        db, clinic_id, appointment_id, "cancelled",
        cancelled_at=datetime.now(timezone.utc),
        cancellation_reason=cancellation_reason,
    )


async def delete_appointment(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    appointment_id: uuid.UUID,
) -> None:
    appt = await db.scalar(
        select(Appointment).where(
            Appointment.id == appointment_id,
            Appointment.clinic_id == clinic_id,
            Appointment.deleted_at.is_(None),
        )
    )
    if not appt:
        raise NotFoundError("Cita")
    appt.deleted_at = datetime.now(timezone.utc)
    await db.commit()


async def list_appointments(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    date_from: date | None = None,
    date_to: date | None = None,
    patient_id: uuid.UUID | None = None,
    dentist_id: uuid.UUID | None = None,
    status: str | None = None,
) -> list[Appointment]:
    q = (
        select(Appointment)
        .options(*_load_options())
        .where(Appointment.clinic_id == clinic_id, Appointment.deleted_at.is_(None))
        .order_by(Appointment.scheduled_at)
    )
    if date_from:
        start_local = datetime(date_from.year, date_from.month, date_from.day, tzinfo=CLINIC_TZ)
        q = q.where(Appointment.scheduled_at >= start_local.astimezone(timezone.utc))
    if date_to:
        end_local = datetime(date_to.year, date_to.month, date_to.day, tzinfo=CLINIC_TZ) + timedelta(days=1)
        q = q.where(Appointment.scheduled_at < end_local.astimezone(timezone.utc))
    if patient_id:
        q = q.where(Appointment.patient_id == patient_id)
    if dentist_id:
        q = q.where(Appointment.dentist_id == dentist_id)
    if status:
        q = q.where(Appointment.status == status)

    result = await db.execute(q)
    return list(result.scalars().all())


async def get_available_slots(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    dentist_id: uuid.UUID,
    slot_date: date,
    duration_minutes: int = 30,
    slot_size: int = 15,
) -> list[str]:
    """Retorna lista de horas disponibles (HH:MM) para el día dado."""
    db_day = datetime(slot_date.year, slot_date.month, slot_date.day).isoweekday() % 7

    wh = await db.scalar(
        select(WorkingHours).where(
            WorkingHours.clinic_id == clinic_id,
            WorkingHours.day_of_week == db_day,
        )
    )
    if not wh or not wh.is_working_day:
        return []

    holiday = await db.scalar(
        select(ClinicHoliday).where(
            ClinicHoliday.clinic_id == clinic_id,
            ClinicHoliday.date == slot_date,
        )
    )
    if holiday and holiday.available_until is None:
        return []

    doctor_day_off = await db.scalar(
        select(UserDayOff).where(
            UserDayOff.user_id == dentist_id,
            UserDayOff.date == slot_date,
        )
    )
    if doctor_day_off and doctor_day_off.available_until is None:
        return []

    # Hora límite del día (la más temprana entre clínica y doctor), si hay horario parcial
    limits = [x.available_until for x in (holiday, doctor_day_off) if x is not None and x.available_until]
    day_limit = min(limits) if limits else None

    # Citas existentes del dentista ese día
    day_start = datetime(slot_date.year, slot_date.month, slot_date.day, tzinfo=CLINIC_TZ).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)
    existing = await db.execute(
        select(Appointment.scheduled_at, Appointment.duration_minutes).where(
            Appointment.clinic_id == clinic_id,
            Appointment.dentist_id == dentist_id,
            Appointment.scheduled_at >= day_start,
            Appointment.scheduled_at < day_end,
            Appointment.status.not_in(["cancelled", "no_show"]),
            Appointment.deleted_at.is_(None),
        )
    )
    booked = [(r.scheduled_at, r.duration_minutes) for r in existing]

    def _slots_from_range(open_t: time | None, close_t: time | None) -> list[str]:
        if not open_t or not close_t:
            return []
        if day_limit is not None and day_limit < close_t:
            close_t = day_limit
        slots = []
        cursor = datetime(slot_date.year, slot_date.month, slot_date.day,
                          open_t.hour, open_t.minute, tzinfo=CLINIC_TZ)
        close_dt = datetime(slot_date.year, slot_date.month, slot_date.day,
                            close_t.hour, close_t.minute, tzinfo=CLINIC_TZ)
        while cursor + timedelta(minutes=duration_minutes) <= close_dt:
            cursor_utc = cursor.astimezone(timezone.utc)
            end_cursor = cursor_utc + timedelta(minutes=duration_minutes)
            is_free = all(
                cursor_utc >= b_start + timedelta(minutes=b_dur) or end_cursor <= b_start
                for b_start, b_dur in booked
            )
            if is_free:
                slots.append(cursor.strftime("%H:%M"))
            cursor += timedelta(minutes=slot_size)
        return slots

    return (
        _slots_from_range(wh.morning_open, wh.morning_close)
        + _slots_from_range(wh.afternoon_open, wh.afternoon_close)
    )


async def auto_link_guest_appointments(db: AsyncSession, clinic_id: uuid.UUID, appts: list) -> int:
    """Vincula reservas online (sin ficha) con el paciente que coincide por teléfono o nombre,
    igual que se hace con los eventos de Google Calendar. Devuelve cuántas vinculó."""
    from app.services.calendar_matching import match_event
    from app.services.calendar_service import _load_patients

    pending = [
        a for a in appts
        if a.patient_id is None and a.status in ("scheduled", "confirmed") and a.deleted_at is None
    ]
    if not pending:
        return 0
    patients = await _load_patients(db, clinic_id)
    if not patients:
        return 0
    linked = 0
    for a in pending:
        m = match_event(a.guest_name or "", a.guest_phone, None, patients)
        if m.patient_id and m.method in ("telefono", "nombre"):
            a.patient_id = m.patient_id
            a.match_method = m.method
            a.match_confidence = m.confidence
            linked += 1
    if linked:
        await db.flush()
    return linked
