import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import CurrentUser, require_permission
from datetime import timedelta
from jose import jwt, JWTError
from app.core.config import get_settings
from app.models.clinic import ClinicSettings
from app.models.calendar import CalendarEvent
from app.services import calendar_service, google_oauth_service as oauth

router = APIRouter(prefix="/calendar", tags=["Google Calendar"])


# ─── OAuth flow ────────────────────────────────────────────────────────────────

@router.get("/oauth/authorize")
async def oauth_authorize(
    user: Annotated[object, require_permission("manage_patients")],
):
    """Devuelve la URL de consentimiento de Google (el frontend redirige)."""
    if not get_settings().google_client_id:
        raise HTTPException(status_code=503, detail="Google OAuth no configurado en el servidor.")
    # El state va firmado y caduca: así nadie puede inventar un callback para otra clínica.
    state = jwt.encode(
        {"clinic": str(user.clinic_id), "type": "gcal_oauth",
         "exp": datetime.now(timezone.utc) + timedelta(minutes=15)},
        get_settings().secret_key, algorithm=get_settings().algorithm,
    )
    url = oauth.build_auth_url(state)
    return {"success": True, "data": {"url": url}}


@router.get("/oauth/callback")
async def oauth_callback(
    code: str,
    state: str,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Google redirige aquí tras el consentimiento. Guarda el refresh_token."""
    try:
        claims = jwt.decode(state, get_settings().secret_key, algorithms=[get_settings().algorithm])
        if claims.get("type") != "gcal_oauth":
            raise JWTError("tipo de state incorrecto")
        clinic_id = uuid.UUID(claims["clinic"])
    except (JWTError, KeyError, ValueError):
        return RedirectResponse(f"{get_settings().frontend_url}/settings?google=error")

    try:
        tokens = await oauth.exchange_code(code)
    except Exception:
        return RedirectResponse(f"{get_settings().frontend_url}/settings?google=error")

    refresh_token = tokens.get("refresh_token")
    if not refresh_token:
        return RedirectResponse(f"{get_settings().frontend_url}/settings?google=error")

    # Obtener calendar ID primario
    access_token = tokens.get("access_token", "")
    try:
        calendar_id = await oauth.get_primary_calendar_id(access_token)
    except Exception:
        calendar_id = "primary"

    result = await db.execute(
        select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id)
    )
    settings = result.scalar_one_or_none()
    if not settings:
        return RedirectResponse(f"{get_settings().frontend_url}/settings?google=error")

    settings.google_refresh_token = refresh_token
    settings.google_calendar_id = calendar_id
    await db.commit()

    return RedirectResponse(f"{get_settings().frontend_url}/settings?google=connected")


@router.delete("/oauth/disconnect")
async def oauth_disconnect(
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(ClinicSettings).where(ClinicSettings.clinic_id == user.clinic_id)
    )
    settings = result.scalar_one_or_none()
    if settings:
        settings.google_refresh_token = None
        settings.google_calendar_id = None
        await db.commit()
    return {"success": True}


# ─── Status ────────────────────────────────────────────────────────────────────

@router.get("/status")
async def get_status(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(
            ClinicSettings.ical_url,
            ClinicSettings.calendar_last_synced_at,
            ClinicSettings.google_refresh_token,
            ClinicSettings.google_calendar_id,
        ).where(ClinicSettings.clinic_id == user.clinic_id)
    )
    row = result.one_or_none()
    oauth_configured = get_settings().google_client_id != ""
    return {
        "success": True,
        "data": {
            "configured": bool(row and (row.ical_url or row.google_refresh_token)),
            "oauth_connected": bool(row and row.google_refresh_token),
            "oauth_available": oauth_configured,
            "calendar_id": row.google_calendar_id if row else None,
            "last_synced_at": row.calendar_last_synced_at.isoformat() if row and row.calendar_last_synced_at else None,
        },
    }


# ─── Sync ──────────────────────────────────────────────────────────────────────

@router.get("/event-colors")
async def get_event_colors(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Devuelve el mapa colorId→hex exacto desde la API de Google Calendar."""
    access_token = await oauth.get_access_token(db, user.clinic_id)
    if not access_token:
        return {"success": True, "data": {}}
    colors = await oauth.get_event_colors(access_token)
    return {"success": True, "data": colors}


@router.post("/sync")
async def trigger_sync(
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    quick: bool = Query(default=False),
):
    result = await calendar_service.sync_calendar(db, user.clinic_id, quick=quick)
    return {"success": True, "data": result}


# ─── Events ────────────────────────────────────────────────────────────────────

@router.get("/events")
async def get_events(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    date_from: str = Query(..., description="YYYY-MM-DD"),
    date_to: str = Query(..., description="YYYY-MM-DD"),
):
    events = await calendar_service.get_events(
        db, user.clinic_id, date_from, date_to, auto_sync=True
    )
    return {"success": True, "data": events}


class LinkPatientBody(BaseModel):
    patient_id: uuid.UUID | None = None


@router.patch("/events/{event_id}/patient")
async def link_event_patient(
    event_id: uuid.UUID,
    body: LinkPatientBody,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Vincula a mano un evento de Google Calendar con un paciente (null = desvincular)."""
    data = await calendar_service.link_event_patient(db, user.clinic_id, event_id, body.patient_id)
    return {"success": True, "data": data}


@router.get("/search")
async def search_events(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: str = Query(..., min_length=2, description="Nombre del paciente o texto del evento"),
):
    """Busca en toda la agenda (Google Calendar + citas de SmileOS) sin importar la fecha."""
    from app.models.appointment import Appointment
    from app.models.patient import Patient

    tokens = [t for t in calendar_service._normalize(q).split() if t]
    if not tokens:
        return {"success": True, "data": []}

    def matches(text: str) -> bool:
        n = calendar_service._normalize(text or "")
        return all(t in n for t in tokens)

    results: list[dict] = []

    ev_rows = (
        await db.execute(
            select(CalendarEvent).where(CalendarEvent.clinic_id == user.clinic_id)
        )
    ).scalars().all()
    for e in ev_rows:
        if matches(e.title):
            results.append({
                "id": f"gcal-{e.id}",
                "source": "gcal",
                "title": e.title,
                "start_at": e.start_at.isoformat(),
                "patient_id": str(e.patient_id) if e.patient_id else None,
            })

    ap_rows = (
        await db.execute(
            select(Appointment, Patient.first_name, Patient.last_name)
            .outerjoin(Patient, Patient.id == Appointment.patient_id)
            .where(Appointment.clinic_id == user.clinic_id, Appointment.deleted_at.is_(None))
        )
    ).all()
    for a, first, last in ap_rows:
        name = f"{first} {last}".strip() if first else (a.guest_name or "")
        if name and matches(name):
            results.append({
                "id": str(a.id),
                "source": "appointment",
                "title": name,
                "start_at": a.scheduled_at.isoformat(),
                "patient_id": str(a.patient_id) if a.patient_id else None,
            })

    now = datetime.now(timezone.utc)
    results.sort(key=lambda r: abs((datetime.fromisoformat(r["start_at"]) - now).total_seconds()))
    return {"success": True, "data": results[:40]}


class CreateGcalEventBody(BaseModel):
    summary: str
    start_at: datetime
    end_at: datetime
    description: str = ""


@router.post("/events")
async def create_gcal_event(
    body: CreateGcalEventBody,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Crea un evento en Google Calendar (requiere OAuth conectado)."""
    access_token = await oauth.get_access_token(db, user.clinic_id)
    if not access_token:
        raise HTTPException(status_code=400, detail="Google Calendar no está conectado con OAuth.")

    result = await db.execute(
        select(ClinicSettings.google_calendar_id).where(ClinicSettings.clinic_id == user.clinic_id)
    )
    cal_id = result.scalar_one_or_none() or "primary"

    gcal_event = await oauth.create_google_event(
        access_token, cal_id,
        body.summary, body.start_at, body.end_at, body.description,
    )

    # Guardar en calendar_events localmente
    now = datetime.now(timezone.utc)
    ev = CalendarEvent(
        clinic_id=user.clinic_id,
        ical_uid=gcal_event["id"],
        google_event_id=gcal_event["id"],
        title=body.summary,
        start_at=body.start_at,
        end_at=body.end_at,
        gcal_color=None,
        created_at=now,
        updated_at=now,
    )
    db.add(ev)
    await db.commit()

    return {"success": True, "data": {"google_event_id": gcal_event["id"]}}
