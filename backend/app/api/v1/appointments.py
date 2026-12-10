import uuid
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import CurrentUser, require_permission
from app.core.exceptions import NotFoundError
from app.schemas.appointment import AppointmentCreate, AppointmentUpdate, CancelRequest
from app.services import appointment_service, audit_service
from app.models.clinic import ClinicSettings

router = APIRouter(prefix="/appointments", tags=["Agenda"])


def _serialize(appt) -> dict:
    patient = appt.patient
    rewards = patient.rewards_account if patient else None
    dentist = appt.dentist
    from datetime import timedelta
    end_at = appt.scheduled_at + timedelta(minutes=appt.duration_minutes)

    def _iso(dt):
        return dt.isoformat() if dt else None

    return {
        "id": str(appt.id),
        "clinic_id": str(appt.clinic_id),
        "patient_id": str(appt.patient_id),
        "patient_name": patient.full_name if patient else (appt.guest_name or ""),
        "guest_phone": appt.guest_phone if not patient else None,
        "contact_phone": (patient.phone if patient else appt.guest_phone) or None,
        "patient_gender": patient.gender if patient else None,
        "patient_birth_date": patient.date_of_birth.isoformat() if patient and patient.date_of_birth else None,
        "patient_rewards_level": rewards.level if rewards else None,
        "dentist_id": str(appt.dentist_id),
        "dentist_name": dentist.full_name if dentist else "",
        "scheduled_at": _iso(appt.scheduled_at),
        "end_at": _iso(end_at),
        "duration_minutes": appt.duration_minutes,
        "appointment_type": appt.appointment_type,
        "source": appt.source,
        "match_method": appt.match_method,
        "match_confidence": appt.match_confidence,
        "status": appt.status,
        "reason": appt.reason,
        "notes": appt.notes,
        "confirmed_at": _iso(appt.confirmed_at),
        "started_at": _iso(appt.started_at),
        "completed_at": _iso(appt.completed_at),
        "cancelled_at": _iso(appt.cancelled_at),
        "cancellation_reason": appt.cancellation_reason,
        "gcal_color_id": appt.gcal_color_id,
        "created_at": _iso(appt.created_at),
    }


@router.post("", status_code=201)
async def create_appointment(
    body: AppointmentCreate,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.create_appointment(
        db, user.clinic_id, user.id, body
    )
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.created", resource_type="appointment", resource_id=str(appt.id),
        description=f"Programó cita para {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )

    # Crear en Google Calendar si hay OAuth conectado
    gcal_warning: str | None = None
    try:
        settings_row = await db.execute(
            select(ClinicSettings.google_refresh_token, ClinicSettings.google_calendar_id)
            .where(ClinicSettings.clinic_id == user.clinic_id)
        )
        cfg = settings_row.one_or_none()
        if cfg and cfg.google_refresh_token:
            from app.services import google_oauth_service as oauth
            from zoneinfo import ZoneInfo
            CLINIC_TZ_GCal = ZoneInfo("America/Managua")
            access_token = await oauth.refresh_access_token(cfg.google_refresh_token)
            cal_id = cfg.google_calendar_id or "primary"
            patient_name = appt.patient.full_name if appt.patient else (appt.guest_name or "")
            start_local = appt.scheduled_at.astimezone(CLINIC_TZ_GCal)
            end_local = (appt.scheduled_at + timedelta(minutes=appt.duration_minutes)).astimezone(CLINIC_TZ_GCal)
            gcal_event = await oauth.create_google_event(
                access_token, cal_id,
                summary=patient_name,
                start_dt=start_local,
                end_dt=end_local,
                description=appt.reason or "",
                color_id=appt.gcal_color_id,
            )
            appt.google_event_id = gcal_event.get("id")
            await db.flush()
    except Exception as e:
        import traceback
        traceback.print_exc()
        gcal_warning = f"Cita guardada, pero no se pudo crear en Google Calendar: {str(e)[:120]}"

    return {"success": True, "data": _serialize(appt), "gcal_warning": gcal_warning}


@router.get("")
async def list_appointments(
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    patient_id: uuid.UUID | None = Query(default=None),
    dentist_id: uuid.UUID | None = Query(default=None),
    status: str | None = Query(default=None),
):
    # Si no se especifica rango, retorna la semana actual
    if not date_from and not date_to:
        today = date.today()
        date_from = today - timedelta(days=today.weekday())  # lunes
        date_to = date_from + timedelta(days=6)              # domingo

    appointments = await appointment_service.list_appointments(
        db, user.clinic_id,
        date_from=date_from, date_to=date_to,
        patient_id=patient_id, dentist_id=dentist_id,
        status=status,
    )
    return {"success": True, "data": [_serialize(a) for a in appointments]}


@router.post("/auto-link")
async def auto_link(
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
    date_from: date = Query(...),
    date_to: date = Query(...),
):
    """Vincula solas las reservas online del rango con el paciente que coincide (teléfono o nombre)."""
    appts = await appointment_service.list_appointments(
        db, user.clinic_id, date_from=date_from, date_to=date_to
    )
    n = await appointment_service.auto_link_guest_appointments(db, user.clinic_id, appts)
    await db.commit()
    return {"success": True, "data": {"linked": n}}


@router.get("/guest-matches")
async def guest_matches(
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
    date_from: date = Query(...),
    date_to: date = Query(...),
):
    """Para las reservas online (sin ficha): paciente que coincide por teléfono o nombre."""
    from app.models.appointment import Appointment as ApptModel
    from app.services.calendar_matching import match_event
    from app.services.calendar_service import _load_patients

    appts = await appointment_service.list_appointments(
        db, user.clinic_id, date_from=date_from, date_to=date_to
    )
    guests = [
        a for a in appts
        if a.patient_id is None and a.status in ("scheduled", "confirmed")
    ]
    if not guests:
        return {"success": True, "data": {}}

    patients = await _load_patients(db, user.clinic_id)
    by_id = {p.id: p for p in patients}

    def _info(p):
        return {"id": str(p.id), "name": f"{p.first_name} {p.last_name}".strip(), "phone": p.phone}

    out: dict = {}
    for a in guests:
        m = match_event(a.guest_name or "", a.guest_phone, None, patients)
        out[str(a.id)] = {
            "method": m.method,
            "confidence": m.confidence if m.patient_id else None,
            "patient": _info(by_id[m.patient_id]) if m.patient_id in by_id else None,
            "candidates": [_info(by_id[c]) for c in m.candidates if c in by_id],
        }
    return {"success": True, "data": out}


@router.get("/deleted")
async def list_deleted_appointments(
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.models.appointment import Appointment as ApptModel
    from app.services.appointment_service import _load_options
    result = await db.execute(
        select(ApptModel)
        .where(
            ApptModel.clinic_id == user.clinic_id,
            ApptModel.deleted_at.is_not(None),
        )
        .options(*_load_options())
        .order_by(ApptModel.deleted_at.desc())
        .limit(100)
    )
    appts = result.scalars().all()
    return {"success": True, "data": [_serialize(a) for a in appts]}


@router.post("/{appointment_id}/restore")
async def restore_appointment(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.models.appointment import Appointment as ApptModel
    from app.services.appointment_service import _load_options
    result = await db.execute(
        select(ApptModel)
        .where(
            ApptModel.id == appointment_id,
            ApptModel.clinic_id == user.clinic_id,
            ApptModel.deleted_at.is_not(None),
        )
        .options(*_load_options())
    )
    appt = result.scalar_one_or_none()
    if not appt:
        raise NotFoundError("Cita eliminada")
    appt.deleted_at = None
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.restored", resource_type="appointment", resource_id=str(appointment_id),
        description=f"Restauró cita del {appt.scheduled_at.strftime('%d/%m/%Y')}",
        patient_id=appt.patient_id,
    )
    await db.commit()
    return {"success": True, "data": _serialize(appt)}


@router.get("/availability")
async def get_availability(
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
    dentist_id: uuid.UUID = Query(...),
    date: date = Query(...),
    duration_minutes: int = Query(default=30, ge=15, le=480),
):
    slots = await appointment_service.get_available_slots(
        db, user.clinic_id, dentist_id, date, duration_minutes
    )
    return {"success": True, "data": {"date": date.isoformat(), "slots": slots}}


@router.get("/{appointment_id}")
async def get_appointment(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("view_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.get_appointment(db, user.clinic_id, appointment_id)
    return {"success": True, "data": _serialize(appt)}


@router.patch("/{appointment_id}")
async def update_appointment(
    appointment_id: uuid.UUID,
    body: AppointmentUpdate,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    update_fields = body.model_dump(exclude_unset=True)
    appt = await appointment_service.update_appointment(db, user.clinic_id, appointment_id, body)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.updated", resource_type="appointment", resource_id=str(appt.id),
        description=f"Editó cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )

    # Sincronizar con Google Calendar si la cita tiene evento vinculado
    if appt.google_event_id and update_fields:
        try:
            settings_row = await db.execute(
                select(ClinicSettings.google_refresh_token, ClinicSettings.google_calendar_id)
                .where(ClinicSettings.clinic_id == user.clinic_id)
            )
            cfg = settings_row.one_or_none()
            if cfg and cfg.google_refresh_token:
                from app.services import google_oauth_service as oauth
                access_token = await oauth.refresh_access_token(cfg.google_refresh_token)
                cal_id = cfg.google_calendar_id or "primary"
                patient_name = appt.patient.full_name if appt.patient else (appt.guest_name or "")
                end_at = appt.scheduled_at + timedelta(minutes=appt.duration_minutes)
                await oauth.update_google_event(
                    access_token, cal_id, appt.google_event_id,
                    summary=patient_name,
                    start_dt=appt.scheduled_at,
                    end_dt=end_at,
                    color_id=appt.gcal_color_id,
                    update_color="gcal_color_id" in update_fields,
                )
        except Exception:
            pass

    return {"success": True, "data": _serialize(appt)}


@router.post("/{appointment_id}/confirm")
async def confirm(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.confirm_appointment(db, user.clinic_id, appointment_id)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.confirmed", resource_type="appointment", resource_id=str(appt.id),
        description=f"Confirmó cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )
    return {"success": True, "data": _serialize(appt)}


@router.post("/{appointment_id}/start")
async def start(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("complete_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.start_appointment(db, user.clinic_id, appointment_id)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.started", resource_type="appointment", resource_id=str(appt.id),
        description=f"Inició cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )
    return {"success": True, "data": _serialize(appt)}


@router.post("/{appointment_id}/complete")
async def complete(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("complete_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.complete_appointment(db, user.clinic_id, appointment_id)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.completed", resource_type="appointment", resource_id=str(appt.id),
        description=f"Completó cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )
    return {"success": True, "data": _serialize(appt)}


@router.post("/{appointment_id}/no-show")
async def no_show(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.no_show_appointment(db, user.clinic_id, appointment_id)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.no_show", resource_type="appointment", resource_id=str(appt.id),
        description=f"Marcó no-show en cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )
    return {"success": True, "data": _serialize(appt)}


@router.delete("/{appointment_id}")
async def delete_appointment(
    appointment_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    # Obtener el google_event_id antes de eliminar de la BD
    from sqlalchemy import select as sa_select
    from app.models.appointment import Appointment as ApptModel
    row = await db.execute(
        sa_select(ApptModel.google_event_id).where(
            ApptModel.id == appointment_id,
            ApptModel.clinic_id == user.clinic_id,
        )
    )
    google_event_id = row.scalar_one_or_none()

    await appointment_service.delete_appointment(db, user.clinic_id, appointment_id)

    # Eliminar también en Google Calendar (fallo silencioso)
    if google_event_id:
        try:
            settings_row = await db.execute(
                select(ClinicSettings.google_refresh_token, ClinicSettings.google_calendar_id)
                .where(ClinicSettings.clinic_id == user.clinic_id)
            )
            cfg = settings_row.one_or_none()
            if cfg and cfg.google_refresh_token:
                from app.services import google_oauth_service as oauth
                access_token = await oauth.refresh_access_token(cfg.google_refresh_token)
                cal_id = cfg.google_calendar_id or "primary"
                await oauth.delete_google_event(access_token, cal_id, google_event_id)
        except Exception:
            pass

    return {"success": True}


@router.post("/{appointment_id}/cancel")
async def cancel(
    appointment_id: uuid.UUID,
    body: CancelRequest,
    user: Annotated[object, require_permission("manage_appointments")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    appt = await appointment_service.cancel_appointment(
        db, user.clinic_id, appointment_id, body.cancellation_reason
    )
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="appointment.cancelled", resource_type="appointment", resource_id=str(appt.id),
        description=f"Canceló cita de {appt.patient.full_name if appt.patient else ''}",
        patient_id=appt.patient_id,
    )
    return {"success": True, "data": _serialize(appt)}
