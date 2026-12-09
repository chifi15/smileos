"""Chat de soporte: cada clínica tiene una sola conversación con el administrador de la plataforma.

La clínica manda mensajes con un tipo (ayuda, petición de cambio o función, problema) y el administrador
responde desde el panel de admin. Cada clínica solo ve su propia conversación.
"""
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.admin import AdminAuth
from app.core.database import get_db
from app.core.dependencies import CurrentUser
from app.core.rate_limit import FailureGuard, TooManyAttemptsError
from app.models.clinic import Clinic, SupportMessage
from app.models.user import User
from app.services import email_service, help_ai_service

router = APIRouter(prefix="/support", tags=["Soporte"])
admin_router = APIRouter(prefix="/admin/support", tags=["Admin"], dependencies=[AdminAuth])

MAX_PER_HOUR = 20  # freno contra spam o un bucle por error
ai_guard = FailureGuard(max_failures=30, window_seconds=3600)  # preguntas al asistente por clínica y hora
LIST_LIMIT = 300


class ClinicMessageIn(BaseModel):
    kind: Literal["ayuda", "peticion", "problema"] = "ayuda"
    body: str = Field(min_length=1, max_length=2000)


class AiTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=1500)


class AiAsk(BaseModel):
    messages: list[AiTurn] = Field(min_length=1, max_length=30)


class AdminMessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


def _row(m: SupportMessage, author: str | None = None) -> dict:
    return {
        "id": str(m.id),
        "sender": m.sender,
        "kind": m.kind,
        "body": m.body,
        "author": author,
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }


async def _messages(db: AsyncSession, clinic_id: uuid.UUID, only_visible_to_clinic: bool = False) -> list[dict]:
    q = (
        select(SupportMessage, User.full_name)
        .outerjoin(User, User.id == SupportMessage.user_id)
        .where(SupportMessage.clinic_id == clinic_id)
    )
    if only_visible_to_clinic:
        q = q.where(SupportMessage.hidden_by_clinic.is_(False))
    rows = (await db.execute(
        q
        .order_by(SupportMessage.created_at.desc())
        .limit(LIST_LIMIT)
    )).all()
    return [_row(m, name) for m, name in reversed(rows)]


# ─── Lado de la clínica ───────────────────────────────────────────────────────

@router.get("/messages")
async def list_messages(user: CurrentUser, db: Annotated[AsyncSession, Depends(get_db)]):
    return {"success": True, "data": await _messages(db, user.clinic_id, only_visible_to_clinic=True)}


@router.post("/messages", status_code=201)
async def send_message(
    body: ClinicMessageIn,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    background: BackgroundTasks,
):
    text = body.body.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Escribe tu mensaje.")
    since = datetime.now(timezone.utc) - timedelta(hours=1)
    recent = await db.scalar(
        select(func.count()).select_from(SupportMessage).where(
            SupportMessage.clinic_id == user.clinic_id,
            SupportMessage.sender == "clinic",
            SupportMessage.created_at >= since,
        )
    )
    if (recent or 0) >= MAX_PER_HOUR:
        raise HTTPException(status_code=429, detail="Enviaste muchos mensajes seguidos. Espera un rato e inténtalo de nuevo.")

    msg = SupportMessage(
        clinic_id=user.clinic_id, user_id=user.id, sender="clinic", kind=body.kind,
        body=text, read_by_admin=False, read_by_clinic=True,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    clinic = await db.scalar(select(Clinic).where(Clinic.id == user.clinic_id))
    background.add_task(
        email_service.send_support_notification_email,
        clinic.name if clinic else "Clínica", user.full_name, body.kind, text,
    )
    return {"success": True, "data": _row(msg, user.full_name)}


@router.post("/clear")
async def clear_conversation(user: CurrentUser, db: Annotated[AsyncSession, Depends(get_db)]):
    """La clínica quita la conversación de su pantalla. El administrador conserva el historial."""
    await db.execute(
        update(SupportMessage)
        .where(SupportMessage.clinic_id == user.clinic_id)
        .values(hidden_by_clinic=True, read_by_clinic=True)
    )
    await db.commit()
    return {"success": True, "data": True}


@router.get("/unread")
async def unread(user: CurrentUser, db: Annotated[AsyncSession, Depends(get_db)]):
    n = await db.scalar(
        select(func.count()).select_from(SupportMessage).where(
            SupportMessage.clinic_id == user.clinic_id,
            SupportMessage.sender == "admin",
            SupportMessage.read_by_clinic.is_(False),
        )
    )
    return {"success": True, "data": {"unread": n or 0}}


@router.post("/read")
async def mark_read(user: CurrentUser, db: Annotated[AsyncSession, Depends(get_db)]):
    await db.execute(
        update(SupportMessage)
        .where(SupportMessage.clinic_id == user.clinic_id, SupportMessage.sender == "admin")
        .values(read_by_clinic=True)
    )
    await db.commit()
    return {"success": True, "data": {"unread": 0}}


@router.post("/ai")
async def ask_assistant(body: AiAsk, user: CurrentUser):
    """Asistente de ayuda con IA. No recibe ni usa datos de la clínica, solo la conversación de ayuda."""
    key = str(user.clinic_id)
    if ai_guard.retry_after(key):
        raise TooManyAttemptsError("Hiciste muchas preguntas seguidas. Espera un rato o escribe a soporte.")
    ai_guard.fail(key)  # cuenta esta pregunta dentro de la ventana
    text = await help_ai_service.answer([t.model_dump() for t in body.messages])
    return {"success": True, "data": {"answer": text}}


# ─── Lado del administrador de la plataforma ──────────────────────────────────

@admin_router.get("/threads")
async def admin_threads(db: Annotated[AsyncSession, Depends(get_db)]):
    """Una fila por clínica con mensajes: último mensaje y cuántos de la clínica faltan por leer."""
    last = (
        select(SupportMessage.clinic_id, func.max(SupportMessage.created_at).label("last_at"))
        .group_by(SupportMessage.clinic_id).subquery()
    )
    unread = (
        select(SupportMessage.clinic_id, func.count().label("n"))
        .where(SupportMessage.sender == "clinic", SupportMessage.read_by_admin.is_(False))
        .group_by(SupportMessage.clinic_id).subquery()
    )
    rows = (await db.execute(
        select(Clinic, last.c.last_at, func.coalesce(unread.c.n, 0))
        .join(last, last.c.clinic_id == Clinic.id)
        .outerjoin(unread, unread.c.clinic_id == Clinic.id)
        .order_by(last.c.last_at.desc())
    )).all()

    threads = []
    for clinic, last_at, n in rows:
        m = await db.scalar(
            select(SupportMessage).where(SupportMessage.clinic_id == clinic.id, SupportMessage.created_at == last_at)
            .order_by(SupportMessage.id).limit(1)
        )
        threads.append({
            "clinic_id": str(clinic.id), "clinic_name": clinic.name, "plan": clinic.plan,
            "last_at": last_at.isoformat(), "last_sender": m.sender if m else None,
            "last_body": (m.body[:140] if m else ""), "unread": int(n),
        })
    return {"success": True, "data": {"threads": threads, "total_unread": sum(t["unread"] for t in threads)}}


@admin_router.get("/clinics/{clinic_id}/messages")
async def admin_messages(clinic_id: uuid.UUID, db: Annotated[AsyncSession, Depends(get_db)]):
    return {"success": True, "data": await _messages(db, clinic_id)}


@admin_router.post("/clinics/{clinic_id}/messages", status_code=201)
async def admin_reply(clinic_id: uuid.UUID, body: AdminMessageIn, db: Annotated[AsyncSession, Depends(get_db)]):
    text = body.body.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Escribe tu respuesta.")
    if not await db.scalar(select(Clinic.id).where(Clinic.id == clinic_id)):
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    msg = SupportMessage(
        clinic_id=clinic_id, user_id=None, sender="admin", kind="respuesta",
        body=text, read_by_admin=True, read_by_clinic=False,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return {"success": True, "data": _row(msg, "Soporte smileos")}


@admin_router.post("/clinics/{clinic_id}/read")
async def admin_mark_read(clinic_id: uuid.UUID, db: Annotated[AsyncSession, Depends(get_db)]):
    await db.execute(
        update(SupportMessage)
        .where(SupportMessage.clinic_id == clinic_id, SupportMessage.sender == "clinic")
        .values(read_by_admin=True)
    )
    await db.commit()
    return {"success": True, "data": True}


@admin_router.get("/unread")
async def admin_unread(db: Annotated[AsyncSession, Depends(get_db)]):
    n = await db.scalar(
        select(func.count()).select_from(SupportMessage).where(
            SupportMessage.sender == "clinic", SupportMessage.read_by_admin.is_(False)
        )
    )
    return {"success": True, "data": {"unread": n or 0}}
