import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings as _get_settings
from app.core.database import get_db
from app.core.dependencies import require_permission
from app.schemas.settings import (
    ClinicSettingsUpdate,
    WorkingHoursBulkUpdate,
    HolidayCreate,
    UserDayOffCreate,
    UserCreate,
    UserUpdate,
    BookingAppointmentType,
)
from app.services import settings_service, audit_service

settings_router = APIRouter(prefix="/settings", tags=["Configuración de Clínica"])
users_router = APIRouter(prefix="/users", tags=["Gestión de Usuarios"])

ALL_FEATURES = ["rewards", "booking", "costos", "finances", "reportes", "actividad", "inventario", "segmentacion"]
BASE_FEATURES = ["costos", "finances", "inventario"]
PLAN_FEATURES: dict[str, list[str]] = {
    "free":   [],
    "pro":    ["booking", "reportes", "actividad", "segmentacion"],
    "ultra":  ["booking", "reportes", "actividad", "segmentacion"],
}


def _resolve_features(settings_obj, user_email: str, plan: str = "free") -> list[str]:
    """Admin de plataforma siempre ve todos los features.
    Si la clínica nunca fue configurada (stored vacío), usa defaults del plan.
    Si el admin ya configuró explícitamente, respeta exactamente lo guardado."""
    cfg = _get_settings()
    if user_email == cfg.admin_email:
        return ALL_FEATURES
    stored = settings_obj.features or []
    if not stored:
        plan_defaults = PLAN_FEATURES.get(plan, [])
        return list(dict.fromkeys(BASE_FEATURES + plan_defaults))
    return list(dict.fromkeys(BASE_FEATURES + stored))


# ─── Defaults ─────────────────────────────────────────────────────────────────

def _default_appt_types() -> list[dict]:
    return [
        {"value": "primera_consulta", "label": "Consulta",   "duration_minutes": 30},
        {"value": "control",          "label": "Control",    "duration_minutes": 30},
        {"value": "limpieza",         "label": "Profilaxis", "duration_minutes": 60},
        {"value": "extraccion",       "label": "Extracción", "duration_minutes": 45},
        {"value": "emergencia",       "label": "Emergencia", "duration_minutes": 30},
    ]


# ─── Serializers ──────────────────────────────────────────────────────────────

def _serialize_settings(s) -> dict:
    return {
        "id": str(s.id),
        "display_name": s.display_name,
        "legal_name": s.legal_name,
        "tax_id": s.tax_id,
        "phone": s.phone,
        "email": s.email,
        "website": s.website,
        "address_line1": s.address_line1,
        "address_line2": s.address_line2,
        "city": s.city,
        "country": s.country,
        "default_appointment_duration_minutes": s.default_appointment_duration_minutes,
        "appointment_slot_size_minutes": s.appointment_slot_size_minutes,
        "currency_code": s.currency_code,
        "currency_symbol": s.currency_symbol,
        "usd_exchange_rate": float(s.usd_exchange_rate) if s.usd_exchange_rate is not None else 37.0,
        "ical_url": s.ical_url,
        "calendar_last_synced_at": s.calendar_last_synced_at.isoformat() if s.calendar_last_synced_at else None,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
        "booking_appointment_types": s.booking_appointment_types or _default_appt_types(),
        "features": s.features or [],
    }


def _serialize_wh(wh) -> dict:
    return {
        "id": str(wh.id),
        "day_of_week": wh.day_of_week,
        "is_working_day": wh.is_working_day,
        "morning_open": wh.morning_open.strftime("%H:%M") if wh.morning_open else None,
        "morning_close": wh.morning_close.strftime("%H:%M") if wh.morning_close else None,
        "afternoon_open": wh.afternoon_open.strftime("%H:%M") if wh.afternoon_open else None,
        "afternoon_close": wh.afternoon_close.strftime("%H:%M") if wh.afternoon_close else None,
    }


def _serialize_holiday(h) -> dict:
    return {
        "id": str(h.id),
        "date": h.date.isoformat(),
        "description": h.description,
        "available_until": h.available_until.strftime("%H:%M") if h.available_until else None,
    }


def _serialize_day_off(d) -> dict:
    return {
        "id": str(d.id),
        "user_id": str(d.user_id),
        "date": d.date.isoformat(),
        "description": d.description,
        "available_until": d.available_until.strftime("%H:%M") if d.available_until else None,
    }


def _serialize_user(u, temp_password: str | None = None) -> dict:
    out = {
        "id": str(u.id),
        "clinic_id": str(u.clinic_id),
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "phone": u.phone,
        "is_active": u.is_active,
        "must_change_password": u.must_change_password,
        "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "gcal_color_id": u.gcal_color_id,
    }
    if temp_password is not None:
        out["temp_password"] = temp_password
    return out


# ─── Configuración ────────────────────────────────────────────────────────────

@settings_router.get("")
async def get_settings(
    user: Annotated[object, require_permission("view_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.models.clinic import Clinic
    from sqlalchemy import select as _select
    config = await settings_service.get_clinic_config(db, user.clinic_id)
    clinic = await db.scalar(_select(Clinic).where(Clinic.id == user.clinic_id))
    serialized = _serialize_settings(config["settings"])
    serialized["features"] = _resolve_features(config["settings"], user.email, clinic.plan if clinic else "free")
    return {
        "success": True,
        "data": {
            "settings": serialized,
            "working_hours": [_serialize_wh(wh) for wh in config["working_hours"]],
            "upcoming_holidays": [_serialize_holiday(h) for h in config["holidays"]],
            "clinic_slug": clinic.slug if clinic else "",
        },
    }


@settings_router.patch("")
async def update_settings(
    body: ClinicSettingsUpdate,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    data = body.model_dump(exclude_none=True)
    if data.get("ical_url") == "":
        data["ical_url"] = None  # desconectar el calendario por enlace
    settings = await settings_service.update_clinic_settings(db, user.clinic_id, data)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="settings.updated", resource_type="settings", resource_id=str(user.clinic_id),
        description="Actualizó configuración de la clínica",
    )
    return {"success": True, "data": _serialize_settings(settings)}


@settings_router.get("/ui-preferences")
async def get_ui_preferences(
    user: Annotated[object, require_permission("view_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from sqlalchemy import select as sa_select
    from app.models.clinic import ClinicSettings
    settings = await db.scalar(sa_select(ClinicSettings).where(ClinicSettings.clinic_id == user.clinic_id))
    return {"success": True, "data": settings.ui_preferences or {} if settings else {}}


@settings_router.patch("/ui-preferences")
async def update_ui_preferences(
    body: dict,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from sqlalchemy import select as sa_select
    from app.models.clinic import ClinicSettings
    settings = await db.scalar(sa_select(ClinicSettings).where(ClinicSettings.clinic_id == user.clinic_id))
    if not settings:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("Configuración de clínica")
    current = settings.ui_preferences or {}
    current.update(body)
    settings.ui_preferences = current
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(settings, "ui_preferences")
    return {"success": True, "data": settings.ui_preferences}


@settings_router.put("/booking-appointment-types")
async def update_booking_appointment_types(
    body: list[BookingAppointmentType],
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from sqlalchemy import select as _select
    from app.models.clinic import ClinicSettings
    from sqlalchemy.orm.attributes import flag_modified
    settings = await db.scalar(_select(ClinicSettings).where(ClinicSettings.clinic_id == user.clinic_id))
    if not settings:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("Configuración de clínica")
    data = [t.model_dump() for t in body]
    settings.booking_appointment_types = data
    flag_modified(settings, "booking_appointment_types")
    await db.commit()
    return {"success": True, "data": data}


@settings_router.put("/working-hours")
async def update_working_hours(
    body: WorkingHoursBulkUpdate,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    entries = [e.model_dump() for e in body.hours]
    hours = await settings_service.bulk_update_working_hours(db, user.clinic_id, entries)
    return {"success": True, "data": [_serialize_wh(wh) for wh in hours]}


@settings_router.post("/holidays", status_code=201)
async def add_holiday(
    body: HolidayCreate,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    holiday = await settings_service.add_holiday(
        db, user.clinic_id, body.date, body.description, body.available_until
    )
    return {"success": True, "data": _serialize_holiday(holiday)}


@settings_router.delete("/holidays/{holiday_id}", status_code=204)
async def delete_holiday(
    holiday_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await settings_service.delete_holiday(db, user.clinic_id, holiday_id)


@settings_router.get("/doctors-days-off")
async def get_doctors_days_off(
    user: Annotated[object, require_permission("view_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    entries = await settings_service.list_all_doctors_days_off(db, user.clinic_id)
    return {
        "success": True,
        "data": [
            {
                "user": _serialize_user(e["user"]),
                "days_off": [_serialize_day_off(d) for d in e["days_off"]],
            }
            for e in entries
        ],
    }


# ─── Usuarios ─────────────────────────────────────────────────────────────────

@users_router.get("")
async def list_users(
    user: Annotated[object, require_permission("view_users")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    users = await settings_service.list_users(db, user.clinic_id)
    return {"success": True, "data": [_serialize_user(u) for u in users]}


@users_router.post("", status_code=201)
async def create_user(
    body: UserCreate,
    user: Annotated[object, require_permission("manage_users")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    data = body.model_dump()
    new_user, temp_password = await settings_service.create_user(db, user.clinic_id, data)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="user.created", resource_type="user", resource_id=str(new_user.id),
        description=f"Creó usuario {new_user.full_name} ({new_user.role})",
    )
    return {"success": True, "data": _serialize_user(new_user, temp_password)}


@users_router.get("/{user_id}")
async def get_user(
    user_id: uuid.UUID,
    user: Annotated[object, require_permission("view_users")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target = await settings_service.get_user(db, user.clinic_id, user_id)
    return {"success": True, "data": _serialize_user(target)}


@users_router.patch("/{user_id}")
async def update_user(
    user_id: uuid.UUID,
    body: UserUpdate,
    user: Annotated[object, require_permission("manage_users")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    data = body.model_dump(exclude_none=True)
    updated = await settings_service.update_user(db, user.clinic_id, user_id, user.role, data)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="user.updated", resource_type="user", resource_id=str(user_id),
        description=f"Actualizó usuario {updated.full_name}",
    )
    return {"success": True, "data": _serialize_user(updated)}


@users_router.post("/{user_id}/reset-password")
async def reset_password(
    user_id: uuid.UUID,
    user: Annotated[object, require_permission("reset_user_passwords")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target, temp_password = await settings_service.reset_user_password(
        db, user.clinic_id, user_id
    )
    return {"success": True, "data": _serialize_user(target, temp_password)}


@users_router.get("/{user_id}/days-off")
async def list_user_days_off(
    user_id: uuid.UUID,
    user: Annotated[object, require_permission("view_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    days = await settings_service.list_user_days_off(db, user.clinic_id, user_id)
    return {"success": True, "data": [_serialize_day_off(d) for d in days]}


@users_router.post("/{user_id}/days-off", status_code=201)
async def add_user_day_off(
    user_id: uuid.UUID,
    body: UserDayOffCreate,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    day_off = await settings_service.add_user_day_off(
        db, user.clinic_id, user_id, body.date, body.description, body.available_until
    )
    return {"success": True, "data": _serialize_day_off(day_off)}


@users_router.delete("/{user_id}/days-off/{day_off_id}", status_code=204)
async def delete_user_day_off(
    user_id: uuid.UUID,
    day_off_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await settings_service.delete_user_day_off(db, user.clinic_id, user_id, day_off_id)
