"""
Sincronización de Google Calendar via iCal (URL privada).
No requiere OAuth — solo la URL secreta .ics de Google Calendar.
"""
import re
import uuid
import asyncio
import unicodedata
from datetime import datetime, timezone, timedelta
from difflib import SequenceMatcher

import httpx
from sqlalchemy import select, delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.calendar import CalendarEvent
from app.models.patient import Patient
from app.models.clinic import ClinicSettings
from app.models.appointment import Appointment
from app.services.calendar_matching import match_event


# ─── iCal parser ──────────────────────────────────────────────────────────────

def _unfold(text: str) -> str:
    """Desdobla líneas continuadas (RFC 5545 §3.1)."""
    return re.sub(r"\r?\n[ \t]", "", text)


def _parse_dt(value: str) -> datetime | None:
    """Parsea DTSTART/DTEND de iCal a datetime UTC."""
    value = value.strip()
    try:
        if len(value) == 8:
            # DATE only: 20260815
            return datetime(int(value[:4]), int(value[4:6]), int(value[6:8]), tzinfo=timezone.utc)
        # Remove trailing Z
        utc = value.endswith("Z")
        clean = value.rstrip("Z").replace("T", "")
        dt = datetime(
            int(clean[0:4]), int(clean[4:6]), int(clean[6:8]),
            int(clean[8:10]) if len(clean) > 8 else 0,
            int(clean[10:12]) if len(clean) > 10 else 0,
            int(clean[12:14]) if len(clean) > 12 else 0,
        )
        if utc:
            return dt.replace(tzinfo=timezone.utc)
        # Sin zona horaria → asumimos UTC (suficiente para calcular antigüedad)
        return dt.replace(tzinfo=timezone.utc)
    except (ValueError, IndexError):
        return None


def _parse_ical(raw: str) -> list[dict]:
    """Extrae VEVENTs de un texto iCal y retorna lista de dicts."""
    text = _unfold(raw)
    events = []
    current: dict | None = None

    for line in text.splitlines():
        if line == "BEGIN:VEVENT":
            current = {}
        elif line == "END:VEVENT":
            if current:
                events.append(current)
            current = None
        elif current is not None and ":" in line:
            # Key puede incluir parámetros: DTSTART;TZID=America/Managua:20260815T100000
            raw_key, _, val = line.partition(":")
            key = raw_key.split(";")[0].upper()
            if key in ("UID", "SUMMARY", "DESCRIPTION", "DTSTART", "DTEND", "STATUS", "COLOR"):
                current[key] = val.strip()

    return events


# ─── Patient matching ──────────────────────────────────────────────────────────

def _normalize(text: str) -> str:
    return unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode("ascii").lower().strip()


def _extract_name(summary: str) -> str:
    """Extrae el nombre del paciente del título del evento."""
    for sep in (" - ", " – ", " | ", " / ", ": "):
        if sep in summary:
            return summary.split(sep)[0].strip()
    return summary.strip()


def _match_patient(name: str, patients: list) -> tuple[uuid.UUID | None, float]:
    return _match_patient_rows(name, patients)


def _match_patient_rows(name: str, patients: list) -> tuple[uuid.UUID | None, float]:
    """Recibe rows con atributos id, first_name, last_name."""
    norm_name = _normalize(name)
    if not norm_name:
        return None, 0.0

    best_id: uuid.UUID | None = None
    best_score = 0.0

    for p in patients:
        full = _normalize(f"{p.first_name} {p.last_name}")
        score = SequenceMatcher(None, norm_name, full).ratio()
        parts = full.split()
        if len(parts) >= 2:
            short = f"{parts[0]} {parts[-1]}"
            score = max(score, SequenceMatcher(None, norm_name, short).ratio())
        if score > best_score:
            best_score = score
            best_id = p.id

    if best_score >= 0.75:
        return best_id, best_score
    return None, 0.0


# ─── Vínculo evento ↔ paciente ────────────────────────────────────────────────

async def _load_patients(db: AsyncSession, clinic_id: uuid.UUID) -> list:
    result = await db.execute(
        select(Patient.id, Patient.first_name, Patient.last_name, Patient.phone, Patient.phone_secondary)
        .where(Patient.clinic_id == clinic_id, Patient.is_active == True)  # noqa: E712
    )
    return list(result.fetchall())


async def _load_manual_links(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Vínculos hechos a mano: se conservan aunque el sync borre y vuelva a crear los eventos.
    Clave = id del evento en Google (o UID de iCal)."""
    result = await db.execute(
        select(CalendarEvent.google_event_id, CalendarEvent.ical_uid, CalendarEvent.patient_id)
        .where(CalendarEvent.clinic_id == clinic_id, CalendarEvent.match_method == "manual")
    )
    links: dict = {}
    for r in result.fetchall():
        links[r.google_event_id or r.ical_uid] = r.patient_id
        links[r.ical_uid] = r.patient_id
    return links


def _match_fields(event_key: str, name: str, description: str | None, summary: str,
                  patients: list, manual_links: dict) -> dict:
    """Campos de vínculo para una fila de calendar_events."""
    if event_key in manual_links:
        pid = manual_links[event_key]
        return {
            "patient_id": pid, "match_confidence": 1.0 if pid else None,
            "match_method": "manual", "match_candidates": None, "event_phone": None,
        }
    m = match_event(name, description, summary, patients)
    return {
        "patient_id": m.patient_id,
        "match_confidence": m.confidence if m.patient_id else None,
        "match_method": m.method,
        "match_candidates": [str(c) for c in m.candidates] or None,
        "event_phone": m.event_phone,
    }


# ─── Google Calendar color names → hex ────────────────────────────────────────

GCAL_COLORS: dict[str, str] = {
    "tomato":    "#D50000",
    "flamingo":  "#E67C73",
    "tangerine": "#F4511E",
    "banana":    "#F6BF26",
    "sage":      "#33B679",
    "basil":     "#0B8043",
    "peacock":   "#039BE5",
    "blueberry": "#3F51B5",
    "lavender":  "#7986CB",
    "grape":     "#8E24AA",
    "graphite":  "#616161",
}


def _resolve_color(raw: str | None) -> str | None:
    if not raw:
        return None
    raw = raw.strip().lower()
    return GCAL_COLORS.get(raw, raw if raw.startswith("#") else None)


# ─── Sync logic ───────────────────────────────────────────────────────────────

SYNC_COOLDOWN_MINUTES = 15


_COLORS_CACHE: dict = {}


async def _fetch_colors_and_calendar(access_token: str, cal_id: str):
    """Colores de eventos y color por defecto del calendario (cacheado 1 h)."""
    import time
    hit = _COLORS_CACHE.get(cal_id)
    if hit and time.time() - hit[0] < 3600:
        return hit[1]
    res = await _fetch_colors_and_calendar_uncached(access_token, cal_id)
    if res[0]:
        _COLORS_CACHE[cal_id] = (time.time(), res)
    return res


async def _fetch_colors_and_calendar_uncached(access_token: str, cal_id: str):
    """Obtiene colores de eventos y color por defecto del calendario en paralelo."""
    import httpx as _httpx
    from app.services import google_oauth_service as oauth

    async def _get_event_colors():
        try:
            return await oauth.get_event_colors(access_token)
        except Exception:
            return {}

    async def _get_cal_color():
        try:
            async with _httpx.AsyncClient() as c:
                r = await c.get(
                    "https://www.googleapis.com/calendar/v3/users/me/calendarList",
                    headers={"Authorization": f"Bearer {access_token}"},
                )
                if r.is_success:
                    for cal in r.json().get("items", []):
                        if cal.get("primary") or cal.get("id") == cal_id:
                            return cal.get("backgroundColor")
        except Exception:
            pass
        return None

    return await asyncio.gather(_get_event_colors(), _get_cal_color())


def _build_event_row(item: dict, clinic_id: uuid.UUID, event_colors: dict,
                     calendar_default_color, smileos_times: set, patients: list, now: datetime,
                     manual_links: dict | None = None, smileos_event_ids: set | None = None,
                     prev_matches: dict | None = None):
    """Convierte un item de Google Calendar en fila para insertar. Retorna None si debe omitirse."""
    if item.get("extendedProperties", {}).get("private", {}).get("smileos") == "1":
        return None
    event_id = item.get("id", "")
    summary = (item.get("summary") or "").strip()
    if not event_id or not summary:
        return None
    start_at = _parse_gcal_dt(item.get("start", {}))
    end_at = _parse_gcal_dt(item.get("end", {}))
    if not start_at:
        return None
    if not end_at:
        end_at = start_at + timedelta(hours=1)
    if smileos_event_ids and event_id in smileos_event_ids:
        return None
    if any(abs((start_at - t).total_seconds()) < 60 for t in smileos_times):
        return None
    color_id = item.get("colorId")
    hex_color = (event_colors.get(str(color_id)) if color_id else None) or calendar_default_color
    patient_name = _extract_name(summary)
    prev = (prev_matches or {}).get(event_id)
    if prev and prev["title"] == summary and event_id not in (manual_links or {}):
        match = prev["fields"]
    else:
        match = _match_fields(event_id, patient_name, item.get("description"), summary, patients, manual_links or {})
    return {
        "id": uuid.uuid4(),
        "clinic_id": clinic_id,
        "ical_uid": event_id,
        "google_event_id": event_id,
        "title": summary,
        "start_at": start_at,
        "end_at": end_at,
        **match,
        "gcal_color": hex_color,
        "created_at": now,
        "updated_at": now,
    }


async def _soft_delete_appointments_removed_in_gcal(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    *,
    removed_event_ids: list[str] | None = None,
    seen_event_ids: set[str] | None = None,
    time_min: datetime | None = None,
    time_max: datetime | None = None,
) -> int:
    """Manda a 'Citas eliminadas' las citas de SmileOS cuyo evento fue borrado en Google Calendar.

    - removed_event_ids: eventos que Google reporta como cancelados (sync incremental).
    - seen_event_ids + rango: en un sync de rango, las citas con evento de Google dentro del
      rango que ya no aparecen se consideran borradas.
    Solo toca citas pendientes (programada/confirmada); nunca las completadas o en progreso.
    """
    conds = [
        Appointment.clinic_id == clinic_id,
        Appointment.deleted_at.is_(None),
        Appointment.google_event_id.is_not(None),
        Appointment.status.in_(["scheduled", "confirmed"]),
    ]
    if removed_event_ids is not None:
        if not removed_event_ids:
            return 0
        conds.append(Appointment.google_event_id.in_(removed_event_ids))
    else:
        if time_min is None or time_max is None or seen_event_ids is None:
            return 0
        conds += [Appointment.scheduled_at >= time_min, Appointment.scheduled_at <= time_max]
        if seen_event_ids:
            conds.append(Appointment.google_event_id.not_in(seen_event_ids))
    result = await db.execute(
        update(Appointment).where(*conds).values(deleted_at=datetime.now(timezone.utc))
    )
    return result.rowcount or 0


async def _load_smileos_appt_keys(db: AsyncSession, clinic_id: uuid.UUID):
    """(horas de citas SIN evento de Google, ids de eventos de Google de citas de SmileOS)."""
    res = await db.execute(
        select(Appointment.scheduled_at, Appointment.google_event_id).where(
            Appointment.clinic_id == clinic_id, Appointment.cancelled_at.is_(None),
            Appointment.deleted_at.is_(None),
        )
    )
    times, ids = set(), set()
    for r in res.fetchall():
        if r.google_event_id:
            ids.add(r.google_event_id)
            continue
        times.add(r.scheduled_at.replace(tzinfo=timezone.utc) if r.scheduled_at.tzinfo is None
                  else r.scheduled_at.astimezone(timezone.utc))
    return times, ids


async def _load_prev_matches(db: AsyncSession, clinic_id: uuid.UUID, time_min, time_max) -> dict:
    res = await db.execute(
        select(CalendarEvent).where(
            CalendarEvent.clinic_id == clinic_id,
            CalendarEvent.start_at >= time_min, CalendarEvent.start_at <= time_max,
        )
    )
    out = {}
    for e in res.scalars().all():
        if e.google_event_id:
            out[e.google_event_id] = {"title": e.title, "fields": {
                "patient_id": e.patient_id, "match_confidence": e.match_confidence,
                "match_method": e.match_method, "match_candidates": e.match_candidates,
                "event_phone": e.event_phone,
            }}
    return out


async def _sync_from_gcal_api(db: AsyncSession, settings, clinic_id: uuid.UUID, pg_insert, quick: bool = False) -> dict:
    """Sincroniza desde Google Calendar API.
    quick=True: usa sync incremental (solo cambios). Si no hay token previo, hace range del mes.
    quick=False: sync completo del último año + 6 meses.
    """
    from app.services import google_oauth_service as oauth

    try:
        access_token = await oauth.refresh_access_token(settings.google_refresh_token)
    except oauth.TokenExpiredError as e:
        settings.google_refresh_token = None
        settings.google_calendar_id = None
        await db.commit()
        return {"error": str(e), "reconnect_required": True}
    except Exception as e:
        return {"error": f"No se pudo obtener access_token: {str(e)}"}

    cal_id = settings.google_calendar_id or "primary"
    now = datetime.now(timezone.utc)

    # ── Sync incremental (quick + token disponible) ───────────────────────────
    if quick and settings.google_sync_token:
        try:
            gcal_items, new_sync_token = await oauth.list_google_events_incremental(
                access_token, cal_id, settings.google_sync_token
            )
        except oauth.SyncTokenExpiredError:
            # Token expirado → limpiar y caer en sync de rango
            settings.google_sync_token = None
        else:
            if not gcal_items:
                settings.calendar_last_synced_at = now
                if new_sync_token:
                    settings.google_sync_token = new_sync_token
                await db.commit()
                return {"total_events": 0, "source": "incremental", "synced_at": now.isoformat()}

            event_colors, calendar_default_color = await _fetch_colors_and_calendar(access_token, cal_id)

            smileos_times, smileos_event_ids = await _load_smileos_appt_keys(db, clinic_id)
            patients = await _load_patients(db, clinic_id)
            manual_links = await _load_manual_links(db, clinic_id)

            cancelled_ids = [i["id"] for i in gcal_items if i.get("status") == "cancelled"]
            active_items = [i for i in gcal_items if i.get("status") != "cancelled"]

            if cancelled_ids:
                await db.execute(
                    delete(CalendarEvent).where(
                        CalendarEvent.clinic_id == clinic_id,
                        CalendarEvent.google_event_id.in_(cancelled_ids),
                    )
                )
            removed_appts = await _soft_delete_appointments_removed_in_gcal(
                db, clinic_id, removed_event_ids=cancelled_ids
            )

            rows = []
            active_ids = [i.get("id", "") for i in active_items if i.get("id")]
            if active_ids:
                await db.execute(
                    delete(CalendarEvent).where(
                        CalendarEvent.clinic_id == clinic_id,
                        CalendarEvent.google_event_id.in_(active_ids),
                    )
                )
            for item in active_items:
                row = _build_event_row(item, clinic_id, event_colors, calendar_default_color, smileos_times, patients, now, manual_links, smileos_event_ids)
                if row:
                    rows.append(row)

            if rows:
                await db.execute(pg_insert(CalendarEvent).values(rows))

            settings.calendar_last_synced_at = now
            if new_sync_token:
                settings.google_sync_token = new_sync_token
            await db.commit()

            return {
                "total_events": len(rows),
                "deleted_events": len(cancelled_ids),
                "removed_appointments": removed_appts,
                "source": "incremental",
                "synced_at": now.isoformat(),
            }

    # ── Sync de rango (completo o primera vez quick) ─────────────────────────
    if quick:
        import calendar as _cal
        time_min = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        last_day = _cal.monthrange(now.year, now.month)[1]
        time_max = now.replace(day=last_day, hour=23, minute=59, second=59, microsecond=0)
    else:
        time_min = now - timedelta(days=365)
        time_max = now + timedelta(days=180)

    try:
        (gcal_items, new_sync_token), (event_colors, calendar_default_color) = await asyncio.gather(
            oauth.list_google_events(access_token, cal_id, time_min, time_max),
            _fetch_colors_and_calendar(access_token, cal_id),
        )
    except Exception as e:
        return {"error": f"Error leyendo Google Calendar API: {str(e)}"}

    smileos_times, smileos_event_ids = await _load_smileos_appt_keys(db, clinic_id)
    prev_matches = await _load_prev_matches(db, clinic_id, time_min, time_max) if quick else {}
    patients = await _load_patients(db, clinic_id)
    manual_links = await _load_manual_links(db, clinic_id)

    rows = []
    seen_ids: set[str] = set()
    cancelled_range_ids: list[str] = []
    for item in gcal_items:
        if item.get("status") == "cancelled":
            if item.get("id"):
                cancelled_range_ids.append(item["id"])
            continue
        if item.get("id"):
            seen_ids.add(item["id"])
        row = _build_event_row(item, clinic_id, event_colors, calendar_default_color, smileos_times, patients, now, manual_links, smileos_event_ids, prev_matches)
        if row:
            rows.append(row)

    removed_appts = await _soft_delete_appointments_removed_in_gcal(
        db, clinic_id, seen_event_ids=seen_ids, time_min=time_min, time_max=time_max
    )
    if cancelled_range_ids:
        removed_appts += await _soft_delete_appointments_removed_in_gcal(
            db, clinic_id, removed_event_ids=cancelled_range_ids
        )

    if quick:
        await db.execute(
            delete(CalendarEvent).where(
                CalendarEvent.clinic_id == clinic_id,
                CalendarEvent.start_at >= time_min,
                CalendarEvent.start_at <= time_max,
            )
        )
    else:
        await db.execute(delete(CalendarEvent).where(CalendarEvent.clinic_id == clinic_id))

    if rows:
        stmt = pg_insert(CalendarEvent).values(rows)
        await db.execute(stmt.on_conflict_do_nothing(constraint="uq_calendar_events_clinic_ical_uid"))

    settings.calendar_last_synced_at = now
    if new_sync_token:
        settings.google_sync_token = new_sync_token
    await db.commit()

    return {
        "total_events": len(rows),
        "source": "google_api",
        "removed_appointments": removed_appts,
        "quick": quick,
        "synced_at": now.isoformat(),
    }


def _parse_gcal_dt(dt_obj: dict) -> datetime | None:
    """Parsea el objeto start/end de Google Calendar API."""
    if not dt_obj:
        return None
    dt_str = dt_obj.get("dateTime") or dt_obj.get("date")
    if not dt_str:
        return None
    try:
        if "T" in dt_str:
            # dateTime: "2026-08-15T10:00:00-06:00"
            return datetime.fromisoformat(dt_str).astimezone(timezone.utc).replace(tzinfo=timezone.utc)
        else:
            # date only: "2026-08-15"
            d = datetime.fromisoformat(dt_str)
            return d.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return None


async def get_sync_status(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    result = await db.execute(
        select(ClinicSettings.ical_url, ClinicSettings.calendar_last_synced_at)
        .where(ClinicSettings.clinic_id == clinic_id)
    )
    row = result.one_or_none()
    if not row:
        return {"configured": False, "last_synced_at": None}
    return {
        "configured": bool(row.ical_url),
        "last_synced_at": row.calendar_last_synced_at.isoformat() if row.calendar_last_synced_at else None,
    }


async def sync_calendar(db: AsyncSession, clinic_id: uuid.UUID, quick: bool = False) -> dict:
    """
    Sincroniza desde Google Calendar API (si hay OAuth) o desde iCal.
    quick=True: solo 7 días atrás + 60 días adelante (mucho más rápido).
    quick=False: sync completo — último año + 6 meses adelante.
    """
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from app.services import google_oauth_service as oauth

    # Obtener configuración
    result = await db.execute(
        select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id)
    )
    settings = result.scalar_one_or_none()
    if not settings:
        return {"error": "Clínica no encontrada."}

    # Si hay OAuth conectado, sincronizar desde la API de Google Calendar (con colores)
    if settings.google_refresh_token:
        return await _sync_from_gcal_api(db, settings, clinic_id, pg_insert, quick=quick)

    if not settings.ical_url:
        return {"error": "No hay URL de iCal configurada."}
    from app.schemas.settings import is_valid_ical_url
    if not is_valid_ical_url(settings.ical_url):
        return {"error": "La dirección iCal no es válida: debe ser la dirección secreta de Google Calendar."}

    # Fetch iCal
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
            resp = await client.get(settings.ical_url)
            resp.raise_for_status()
            raw = resp.text
    except httpx.HTTPError as e:
        return {"error": f"No se pudo descargar el calendario: {str(e)}"}

    # Parse
    ical_events = _parse_ical(raw)

    # Cargar pacientes activos para matching (un solo query)
    patients = await _load_patients(db, clinic_id)
    manual_links = await _load_manual_links(db, clinic_id)

    # Construir lista de dicts para bulk upsert (procesado en memoria)
    now = datetime.now(timezone.utc)
    rows = []
    matched = 0

    for ev in ical_events:
        uid = ev.get("UID", "")
        summary = ev.get("SUMMARY", "").strip()
        if not uid or not summary:
            continue
        if ev.get("STATUS", "").upper() == "CANCELLED":
            continue

        start_at = _parse_dt(ev.get("DTSTART", ""))
        end_at = _parse_dt(ev.get("DTEND", ev.get("DTSTART", "")))
        if not start_at:
            continue
        if not end_at:
            end_at = start_at + timedelta(hours=1)

        # Match paciente (en memoria, sin queries adicionales)
        patient_name = _extract_name(summary)
        match = _match_fields(uid, patient_name, ev.get("DESCRIPTION"), summary, patients, manual_links)
        if match["patient_id"]:
            matched += 1

        rows.append({
            "id": uuid.uuid4(),
            "clinic_id": clinic_id,
            "ical_uid": uid,
            "title": summary,
            "start_at": start_at,
            "end_at": end_at,
            **match,
            "gcal_color": _resolve_color(ev.get("COLOR")),
            "created_at": now,
            "updated_at": now,
        })

    total = len(rows)

    if rows:
        # Bulk upsert: INSERT ... ON CONFLICT DO UPDATE (un solo statement SQL)
        stmt = pg_insert(CalendarEvent).values(rows)
        stmt = stmt.on_conflict_do_update(
            constraint="uq_calendar_events_clinic_ical_uid",
            set_={
                "title": stmt.excluded.title,
                "start_at": stmt.excluded.start_at,
                "end_at": stmt.excluded.end_at,
                "patient_id": stmt.excluded.patient_id,
                "match_confidence": stmt.excluded.match_confidence,
                "match_method": stmt.excluded.match_method,
                "match_candidates": stmt.excluded.match_candidates,
                "event_phone": stmt.excluded.event_phone,
                "gcal_color": stmt.excluded.gcal_color,
                "updated_at": stmt.excluded.updated_at,
            },
        )
        await db.execute(stmt)

    settings.calendar_last_synced_at = now
    await db.commit()

    colors_found = sum(1 for r in rows if r.get("gcal_color"))
    return {
        "total_events": total,
        "matched_patients": matched,
        "colors_found": colors_found,
        "synced_at": now.isoformat(),
    }


async def get_events(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    date_from: str,
    date_to: str,
    auto_sync: bool = True,
) -> list[dict]:
    """Retorna eventos en el rango, disparando sync automático si toca."""
    if auto_sync:
        result = await db.execute(
            select(
                ClinicSettings.calendar_last_synced_at,
                ClinicSettings.ical_url,
                ClinicSettings.google_refresh_token,
            )
            .where(ClinicSettings.clinic_id == clinic_id)
        )
        row = result.one_or_none()
        has_source = row and (row.ical_url or row.google_refresh_token)
        if has_source:
            stale = (
                row.calendar_last_synced_at is None
                or (datetime.now(timezone.utc) - row.calendar_last_synced_at)
                > timedelta(minutes=SYNC_COOLDOWN_MINUTES)
            )
            if stale:
                await sync_calendar(db, clinic_id, quick=True)

    from sqlalchemy import and_
    from datetime import date as _date

    try:
        start = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
        end = datetime.fromisoformat(date_to).replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
    except ValueError:
        return []

    result = await db.execute(
        select(CalendarEvent)
        .where(
            CalendarEvent.clinic_id == clinic_id,
            CalendarEvent.start_at >= start,
            CalendarEvent.start_at <= end,
        )
        .order_by(CalendarEvent.start_at)
    )
    events = list(result.scalars().all())

    # Datos del paciente vinculado (para recordatorios)
    from app.models.patient import Patient
    pids = {e.patient_id for e in events if e.patient_id}
    for e in events:
        for c in (e.match_candidates or []):
            try:
                pids.add(uuid.UUID(c))
            except ValueError:
                pass
    patients: dict = {}
    if pids:
        prow = await db.execute(select(Patient).where(Patient.id.in_(pids), Patient.clinic_id == clinic_id))
        patients = {p.id: p for p in prow.scalars().all()}

    return [
        {
            "id": str(e.id),
            "ical_uid": e.ical_uid,
            "title": e.title,
            "start_at": e.start_at.isoformat(),
            "end_at": e.end_at.isoformat(),
            "patient_id": str(e.patient_id) if e.patient_id else None,
            "patient_name": patients[e.patient_id].full_name if e.patient_id in patients else None,
            "patient_phone": patients[e.patient_id].phone if e.patient_id in patients else None,
            "patient_gender": patients[e.patient_id].gender if e.patient_id in patients else None,
            "patient_birth_date": (
                patients[e.patient_id].date_of_birth.isoformat()
                if e.patient_id in patients and patients[e.patient_id].date_of_birth else None
            ),
            "match_confidence": e.match_confidence,
            "match_method": e.match_method,
            "event_phone": e.event_phone,
            "candidates": [
                {"id": str(p.id), "name": p.full_name, "phone": p.phone}
                for p in (patients.get(uuid.UUID(c)) for c in (e.match_candidates or []))
                if p is not None
            ],
            "gcal_color": e.gcal_color,
        }
        for e in events
    ]


async def link_event_patient(
    db: AsyncSession, clinic_id: uuid.UUID, event_id: uuid.UUID, patient_id: uuid.UUID | None
) -> dict:
    """Vincula (o desvincula, con patient_id=None) un evento a mano. El vínculo manual
    se conserva en los siguientes sync."""
    from app.core.exceptions import NotFoundError
    from app.core.tenancy import ensure_in_clinic

    ev = await db.scalar(
        select(CalendarEvent).where(CalendarEvent.id == event_id, CalendarEvent.clinic_id == clinic_id)
    )
    if not ev:
        raise NotFoundError("Evento")
    await ensure_in_clinic(db, Patient, patient_id, clinic_id, "Paciente")

    ev.patient_id = patient_id
    ev.match_confidence = 1.0 if patient_id else None
    ev.match_method = "manual"
    ev.match_candidates = None
    ev.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": str(ev.id), "patient_id": str(patient_id) if patient_id else None}
