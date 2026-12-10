"""
Endpoints públicos para que los pacientes reserven citas.
No requieren autenticación.
"""
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.calendar import CalendarEvent
from app.models.clinic import Clinic, ClinicSettings, WorkingHours, ClinicHoliday, UserDayOff
from app.models.user import User
from app.models.appointment import Appointment
from app.services.appointment_service import get_available_slots, CLINIC_TZ

router = APIRouter(prefix="/booking", tags=["Reservas públicas"])


async def _get_clinic(slug: str, db: AsyncSession) -> Clinic:
    clinic = await db.scalar(select(Clinic).where(Clinic.slug == slug, Clinic.is_active == True))  # noqa: E712
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada")
    return clinic


_DEFAULT_APPT_TYPES = [
    {"value": "primera_consulta", "label": "Consulta",   "duration_minutes": 30},
    {"value": "control",          "label": "Control",    "duration_minutes": 30},
    {"value": "limpieza",         "label": "Profilaxis", "duration_minutes": 60},
    {"value": "extraccion",       "label": "Extracción", "duration_minutes": 45},
    {"value": "emergencia",       "label": "Emergencia", "duration_minutes": 30},
]


def _appt_types(settings) -> list[dict]:
    if settings and settings.booking_appointment_types:
        return settings.booking_appointment_types
    return _DEFAULT_APPT_TYPES


def _type_duration(t: dict, fallback: int) -> int:
    d = t.get("duration_minutes")
    return int(d) if d else fallback


def _duration_for_type(types: list[dict], value: str, fallback: int) -> int:
    for t in types:
        if t.get("value") == value:
            return _type_duration(t, fallback)
    return fallback


def _distinct_durations(types: list[dict], fallback: int) -> list[int]:
    ds = sorted({_type_duration(t, fallback) for t in types})
    return ds or [fallback]


async def _day_conflict_data(db: AsyncSession, clinic_id, slot_date: date):
    """Eventos de Google Calendar y citas de toda la clínica ese día (comparte una sola sala)."""
    day_start_utc = datetime(
        slot_date.year, slot_date.month, slot_date.day, tzinfo=CLINIC_TZ
    ).astimezone(timezone.utc)
    day_end_utc = day_start_utc + timedelta(days=1)

    gcal_events = (await db.execute(
        select(CalendarEvent.start_at, CalendarEvent.end_at).where(
            CalendarEvent.clinic_id == clinic_id,
            CalendarEvent.start_at < day_end_utc,
            CalendarEvent.end_at > day_start_utc,
        )
    )).all()

    all_clinic_appts = (await db.execute(
        select(Appointment.scheduled_at, Appointment.duration_minutes).where(
            Appointment.clinic_id == clinic_id,
            Appointment.scheduled_at >= day_start_utc,
            Appointment.scheduled_at < day_end_utc,
            Appointment.status.not_in(["cancelled", "no_show"]),
            Appointment.deleted_at.is_(None),
        )
    )).all()
    clinic_booked = [(r.scheduled_at, r.duration_minutes) for r in all_clinic_appts]
    return gcal_events, clinic_booked


def _slot_conflicts(slot: str, slot_date: date, dur: int, gcal_events, clinic_booked) -> bool:
    h, m = map(int, slot.split(":"))
    slot_start = datetime(
        slot_date.year, slot_date.month, slot_date.day, h, m, tzinfo=CLINIC_TZ
    ).astimezone(timezone.utc)
    slot_end = slot_start + timedelta(minutes=dur)
    if any(slot_start < ev_end and slot_end > ev_start for ev_start, ev_end in gcal_events):
        return True
    return any(
        slot_start < _aware(b_start) + timedelta(minutes=b_dur) and slot_end > _aware(b_start)
        for b_start, b_dur in clinic_booked
    )


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


# ─── Info de la clínica ──────────────────────────────────────────────────────

@router.get("/{clinic_slug}")
async def get_booking_info(
    clinic_slug: str,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    clinic = await _get_clinic(clinic_slug, db)

    settings = await db.scalar(
        select(ClinicSettings).where(ClinicSettings.clinic_id == clinic.id)
    )

    working_hours = (await db.execute(
        select(WorkingHours).where(WorkingHours.clinic_id == clinic.id)
    )).scalars().all()

    dentists = (await db.execute(
        select(User).where(
            User.clinic_id == clinic.id,
            User.role.in_(["dentist", "clinic_owner"]),
            User.is_active == True,  # noqa: E712
        ).order_by(User.full_name)
    )).scalars().all()

    appt_types = _appt_types(settings)

    return {
        "success": True,
        "data": {
            "clinic_name": settings.display_name if settings and settings.display_name else clinic.name,
            "slug": clinic.slug,
            "phone": settings.phone if settings else None,
            "address": settings.address_line1 if settings else None,
            "city": settings.city if settings else None,
            "default_duration": settings.default_appointment_duration_minutes if settings else 60,
            "slot_size": settings.appointment_slot_size_minutes if settings else 60,
            "appointment_types": appt_types,
            "working_days": [
                {
                    "day": wh.day_of_week,
                    "is_working": wh.is_working_day,
                    "morning_open": wh.morning_open.strftime("%H:%M") if wh.morning_open else None,
                    "morning_close": wh.morning_close.strftime("%H:%M") if wh.morning_close else None,
                    "afternoon_open": wh.afternoon_open.strftime("%H:%M") if wh.afternoon_open else None,
                    "afternoon_close": wh.afternoon_close.strftime("%H:%M") if wh.afternoon_close else None,
                }
                for wh in sorted(working_hours, key=lambda w: w.day_of_week)
            ],
            "dentists": [
                {"id": str(d.id), "name": d.full_name}
                for d in dentists
            ],
        },
    }


# ─── Slots disponibles ───────────────────────────────────────────────────────

@router.get("/{clinic_slug}/slots")
async def get_booking_slots(
    clinic_slug: str,
    date_str: str = Query(alias="date"),
    dentist_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    clinic = await _get_clinic(clinic_slug, db)

    try:
        slot_date = date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=422, detail="Fecha inválida, usa YYYY-MM-DD")

    if slot_date < date.today():
        return {"success": True, "data": {"slots": [], "slot_dentist": {}}}

    settings = await db.scalar(
        select(ClinicSettings).where(ClinicSettings.clinic_id == clinic.id)
    )
    default_duration = settings.default_appointment_duration_minutes if settings else 60
    types = _appt_types(settings)
    durations = _distinct_durations(types, default_duration)
    slot_size = 60  # pacientes ven horarios cada hora

    # Filtrar por dentista específico si se indica
    dentist_filter = [
        User.clinic_id == clinic.id,
        User.role.in_(["dentist", "clinic_owner", "admin"]),
        User.is_active == True,  # noqa: E712
    ]
    if dentist_id:
        try:
            dentist_filter.append(User.id == uuid.UUID(dentist_id))
        except ValueError:
            pass

    dentists = (await db.execute(select(User).where(*dentist_filter))).scalars().all()

    if not dentists:
        return {"success": True, "data": {"slots": [], "slot_dentist": {}}}

    # Eventos de Google Calendar y citas de toda la clínica ese día (una sola sala)
    gcal_events, clinic_booked = await _day_conflict_data(db, clinic.id, slot_date)

    # Para cada hora: el tratamiento más largo (en minutos) que cabe ahí
    slot_max: dict[str, int] = {}
    slot_dentist: dict[str, str] = {}

    for dentist in dentists:
        for dur in durations:
            dentist_slots = await get_available_slots(
                db, clinic.id, dentist.id, slot_date, dur, slot_size
            )
            for s_ in dentist_slots:
                if _slot_conflicts(s_, slot_date, dur, gcal_events, clinic_booked):
                    continue
                if dur > slot_max.get(s_, 0):
                    slot_max[s_] = dur
                slot_dentist.setdefault(s_, str(dentist.id))

    all_slots = set(slot_max)
    sorted_slots = sorted(all_slots)
    return {
        "success": True,
        "data": {
            "date": date_str,
            "slots": sorted_slots,
            "slot_dentist": slot_dentist,
            "slot_max_minutes": slot_max,
        },
    }


# ─── Días disponibles del mes ────────────────────────────────────────────────

@router.get("/{clinic_slug}/available-days")
async def get_available_days(
    clinic_slug: str,
    month: str = Query(..., description="YYYY-MM"),
    dentist_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    import calendar as _cal
    from collections import defaultdict
    from zoneinfo import ZoneInfo

    clinic = await _get_clinic(clinic_slug, db)

    try:
        year, mon = map(int, month.split("-"))
    except ValueError:
        raise HTTPException(status_code=422, detail="month debe ser YYYY-MM")

    settings = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic.id))
    default_duration = settings.default_appointment_duration_minutes if settings else 60
    duration = min(_distinct_durations(_appt_types(settings), default_duration))
    slot_size = 60

    wh_rows = (await db.execute(
        select(WorkingHours).where(WorkingHours.clinic_id == clinic.id)
    )).scalars().all()
    wh_map = {wh.day_of_week: wh for wh in wh_rows}

    days_in_month = _cal.monthrange(year, mon)[1]
    first_day = date(year, mon, 1)
    last_day = date(year, mon, days_in_month)

    holiday_rows = (await db.execute(
        select(ClinicHoliday.date, ClinicHoliday.available_until).where(
            ClinicHoliday.clinic_id == clinic.id,
            ClinicHoliday.date >= first_day,
            ClinicHoliday.date <= last_day,
        )
    )).all()
    # Solo los festivos de día completo bloquean; los parciales limitan el horario
    holiday_dates = {r.date for r in holiday_rows if r.available_until is None}
    holiday_limit = {r.date: r.available_until for r in holiday_rows if r.available_until is not None}

    dentist_filter = [
        User.clinic_id == clinic.id,
        User.role.in_(["dentist", "clinic_owner", "admin"]),
        User.is_active == True,  # noqa: E712
    ]
    if dentist_id:
        try:
            dentist_filter.append(User.id == uuid.UUID(dentist_id))
        except ValueError:
            pass
    dentists = (await db.execute(select(User).where(*dentist_filter))).scalars().all()

    # Días libres de cada doctor en el mes — {user_id: set(dates)}
    dentist_ids = [d.id for d in dentists]
    days_off_rows = (await db.execute(
        select(UserDayOff.user_id, UserDayOff.date, UserDayOff.available_until).where(
            UserDayOff.user_id.in_(dentist_ids),
            UserDayOff.date >= first_day,
            UserDayOff.date <= last_day,
        )
    )).all()
    days_off_by_dentist: dict = {}   # día completo
    partial_by_dentist: dict = {}    # {(user_id, date): hora límite}
    for row in days_off_rows:
        if row.available_until is None:
            days_off_by_dentist.setdefault(row.user_id, set()).add(row.date)
        else:
            partial_by_dentist[(row.user_id, row.date)] = row.available_until

    _TZ = ZoneInfo("America/Managua")
    month_start_utc = datetime(year, mon, 1, tzinfo=_TZ).astimezone(timezone.utc)
    month_end_utc = datetime(year, mon, days_in_month, 23, 59, 59, tzinfo=_TZ).astimezone(timezone.utc)

    appts_result = (await db.execute(
        select(Appointment.scheduled_at, Appointment.duration_minutes).where(
            Appointment.clinic_id == clinic.id,
            Appointment.scheduled_at >= month_start_utc,
            Appointment.scheduled_at <= month_end_utc,
            Appointment.status.not_in(["cancelled", "no_show"]),
            Appointment.deleted_at.is_(None),
        )
    )).all()

    appts_by_date: dict = defaultdict(list)
    for appt in appts_result:
        scheduled = appt.scheduled_at
        if scheduled.tzinfo is None:
            scheduled = scheduled.replace(tzinfo=timezone.utc)
        local_date = scheduled.astimezone(_TZ).date()
        appts_by_date[local_date].append((scheduled.astimezone(timezone.utc), appt.duration_minutes))

    today = date.today()
    available_days = []

    for day_num in range(1, days_in_month + 1):
        d = date(year, mon, day_num)
        if d < today:
            continue
        if d in holiday_dates:
            continue
        dow = datetime(year, mon, day_num).isoweekday() % 7
        wh = wh_map.get(dow)
        if not wh or not wh.is_working_day:
            continue
        if not dentists:
            continue

        # Doctores disponibles ese día (excluyendo quienes tienen el día completo libre)
        available_dentists = [
            doc for doc in dentists
            if d not in days_off_by_dentist.get(doc.id, set())
        ]
        if not available_dentists:
            continue

        # Hora límite del día: la clínica puede cerrar antes y cada doctor puede atender solo hasta cierta hora.
        # Gana el doctor que atiende más tarde (basta que uno pueda para que el día esté disponible).
        def _doc_limit(doc):
            return partial_by_dentist.get((doc.id, d))
        if any(_doc_limit(doc) is None for doc in available_dentists):
            doc_limit = None
        else:
            doc_limit = max(_doc_limit(doc) for doc in available_dentists)
        limits = [x for x in (holiday_limit.get(d), doc_limit) if x is not None]
        day_limit = min(limits) if limits else None

        def _slots(open_t, close_t):
            if not open_t or not close_t:
                return []
            if day_limit is not None and day_limit < close_t:
                close_t = day_limit
            result = []
            cursor = datetime(year, mon, day_num, open_t.hour, open_t.minute, tzinfo=_TZ).astimezone(timezone.utc)
            close_utc = datetime(year, mon, day_num, close_t.hour, close_t.minute, tzinfo=_TZ).astimezone(timezone.utc)
            while cursor + timedelta(minutes=duration) <= close_utc:
                result.append(cursor)
                cursor += timedelta(minutes=slot_size)
            return result

        possible = _slots(wh.morning_open, wh.morning_close) + _slots(wh.afternoon_open, wh.afternoon_close)
        if not possible:
            continue

        day_booked = appts_by_date.get(d, [])
        has_free = any(
            not any(
                s < b_start + timedelta(minutes=b_dur) and s + timedelta(minutes=duration) > b_start
                for b_start, b_dur in day_booked
            )
            for s in possible
        )
        if has_free:
            available_days.append(d.isoformat())

    return {
        "success": True,
        "data": {
            "available_days": available_days,
            "holidays": [h.isoformat() for h in holiday_dates],
        },
    }


# ─── Crear solicitud de cita ─────────────────────────────────────────────────

class BookingRequest(BaseModel):
    date: str
    time: str
    guest_name: str
    guest_phone: str = ""
    appointment_type: str = "primera_consulta"
    reason: str = ""
    dentist_id: str | None = None  # ID del dentista elegido por el paciente


@router.post("/{clinic_slug}/request")
async def create_booking_request(
    clinic_slug: str,
    body: BookingRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    clinic = await _get_clinic(clinic_slug, db)

    if len(body.guest_name.split()) < 2:
        raise HTTPException(status_code=422, detail="Escribe al menos un nombre y un apellido.")
    if sum(c.isdigit() for c in body.guest_phone) < 7:
        raise HTTPException(status_code=422, detail="El número de teléfono es obligatorio.")

    try:
        slot_date = date.fromisoformat(body.date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Fecha inválida")

    if slot_date < date.today():
        raise HTTPException(status_code=422, detail="No se pueden reservar citas en el pasado")

    try:
        hour, minute = map(int, body.time.split(":"))
    except ValueError:
        raise HTTPException(status_code=422, detail="Hora inválida")

    settings = await db.scalar(
        select(ClinicSettings).where(ClinicSettings.clinic_id == clinic.id)
    )
    default_duration = settings.default_appointment_duration_minutes if settings else 60
    types = _appt_types(settings)
    duration = _duration_for_type(types, body.appointment_type, default_duration)
    slot_size = 60  # pacientes ven horarios cada hora

    # Buscar dentistas disponibles (respetando preferencia del paciente)
    dentist_filter = [
        User.clinic_id == clinic.id,
        User.role.in_(["dentist", "clinic_owner", "admin"]),
        User.is_active == True,  # noqa: E712
    ]
    if body.dentist_id:
        try:
            dentist_filter.append(User.id == uuid.UUID(body.dentist_id))
        except ValueError:
            pass

    dentists = (await db.execute(select(User).where(*dentist_filter))).scalars().all()

    if not dentists:
        raise HTTPException(status_code=422, detail="No hay dentistas disponibles")

    gcal_events, clinic_booked = await _day_conflict_data(db, clinic.id, slot_date)

    available_dentist = None
    for dentist in dentists:
        slots = await get_available_slots(
            db, clinic.id, dentist.id, slot_date, duration, slot_size
        )
        if body.time in slots and not _slot_conflicts(body.time, slot_date, duration, gcal_events, clinic_booked):
            available_dentist = dentist
            break

    if not available_dentist:
        # ¿Cabría un tratamiento más corto? Entonces el problema es la duración, no que esté ocupado.
        shortest = min(_distinct_durations(types, default_duration))
        if shortest < duration:
            for dentist in dentists:
                short_slots = await get_available_slots(
                    db, clinic.id, dentist.id, slot_date, shortest, slot_size
                )
                if body.time in short_slots and not _slot_conflicts(body.time, slot_date, shortest, gcal_events, clinic_booked):
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"A esa hora no hay tiempo suficiente: este tratamiento dura aproximadamente "
                            f"{duration} min. Elige otra hora o un tratamiento más corto."
                        ),
                    )
        raise HTTPException(status_code=409, detail="El horario ya no está disponible")

    scheduled_at = datetime(
        slot_date.year, slot_date.month, slot_date.day,
        hour, minute, tzinfo=CLINIC_TZ
    ).astimezone(timezone.utc).replace(tzinfo=None)

    owner = await db.scalar(
        select(User).where(
            User.clinic_id == clinic.id,
            User.role == "clinic_owner",
        )
    )
    if not owner:
        owner = dentists[0]

    appointment = Appointment(
        id=uuid.uuid4(),
        clinic_id=clinic.id,
        dentist_id=available_dentist.id,
        created_by_id=owner.id,
        scheduled_at=scheduled_at,
        duration_minutes=duration,
        appointment_type=body.appointment_type,
        guest_name=body.guest_name.strip(),
        guest_phone=body.guest_phone.strip() or None,
        reason=body.reason.strip() or None,
        status="scheduled",
        source="online",
        gcal_color_id=available_dentist.gcal_color_id,
    )
    db.add(appointment)
    await db.commit()
    await db.refresh(appointment)

    # Vincular con el paciente si ya existe en la clínica (teléfono o nombre)
    try:
        from app.services import appointment_service as _appt_svc
        if await _appt_svc.auto_link_guest_appointments(db, clinic.id, [appointment]):
            await db.commit()
    except Exception:
        await db.rollback()
        import traceback
        traceback.print_exc()
    await db.refresh(appointment)

    # Crear evento en Google Calendar si hay OAuth conectado
    try:
        if settings and settings.google_refresh_token:
            from app.services import google_oauth_service as oauth
            from zoneinfo import ZoneInfo
            _CLINIC_TZ = ZoneInfo("America/Managua")
            from datetime import timezone as _tz
            access_token = await oauth.refresh_access_token(settings.google_refresh_token)
            cal_id = settings.google_calendar_id or "primary"
            scheduled_utc = appointment.scheduled_at
            if scheduled_utc.tzinfo is None:
                scheduled_utc = scheduled_utc.replace(tzinfo=_tz.utc)
            start_local = scheduled_utc.astimezone(_CLINIC_TZ)
            end_local = (scheduled_utc + timedelta(minutes=duration)).astimezone(_CLINIC_TZ)
            gcal_event = await oauth.create_google_event(
                access_token, cal_id,
                summary=body.guest_name.strip(),
                start_dt=start_local,
                end_dt=end_local,
                description=body.reason.strip() if body.reason else "",
                color_id=available_dentist.gcal_color_id,
            )
            appointment.google_event_id = gcal_event.get("id")
            await db.commit()
    except Exception:
        import traceback
        traceback.print_exc()

    # Notificar por email a la clínica
    notify_email = (settings.email if settings and settings.email else None) or owner.email
    if notify_email:
        from app.services.email_service import send_booking_notification_email
        from datetime import timezone as _tz2
        import asyncio
        scheduled_utc_mail = appointment.scheduled_at
        if scheduled_utc_mail.tzinfo is None:
            scheduled_utc_mail = scheduled_utc_mail.replace(tzinfo=_tz2.utc)
        asyncio.get_running_loop().run_in_executor(
            None,
            send_booking_notification_email,
            notify_email,
            settings.display_name if settings and settings.display_name else clinic.name,
            body.guest_name.strip(),
            body.guest_phone,
            scheduled_utc_mail,
            duration,
            available_dentist.full_name,
            body.appointment_type,
            body.reason.strip() if body.reason else "",
        )

    return {
        "success": True,
        "data": {
            "id": str(appointment.id),
            "scheduled_at": appointment.scheduled_at.isoformat(),
            "dentist_name": available_dentist.full_name,
            "duration_minutes": duration,
        },
    }
