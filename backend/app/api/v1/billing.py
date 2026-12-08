from typing import Annotated
from datetime import datetime, timezone

import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import get_settings
from app.core.dependencies import CurrentUser, require_permission
from app.services import paypal_service
from app.models.clinic import Clinic
from app.models.patient import Patient
from app.core.plans import PLANS, DEFAULT_PLAN

router = APIRouter(prefix="/billing", tags=["Billing"])
logger = logging.getLogger(__name__)


@router.get("/plan")
async def get_plan(
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    clinic = await db.scalar(select(Clinic).where(Clinic.id == user.clinic_id))
    plan_key = (clinic.plan if clinic else DEFAULT_PLAN) or DEFAULT_PLAN
    plan_cfg = PLANS.get(plan_key, PLANS[DEFAULT_PLAN])

    # Si el plan de pago expiró, degradar a free en la respuesta
    is_expired = False
    if clinic and clinic.plan_expires_at and plan_key != "free":
        if clinic.plan_expires_at < datetime.now(timezone.utc):
            plan_key = "free"
            plan_cfg = PLANS["free"]
            is_expired = True

    patient_count = await db.scalar(
        select(func.count()).where(
            Patient.clinic_id == user.clinic_id,
            Patient.is_active == True,  # noqa: E712
        )
    ) or 0

    limit = plan_cfg["patient_limit"]

    days_left = None
    if clinic and clinic.plan_expires_at and (clinic.plan or "free") != "free":
        days_left = (clinic.plan_expires_at - datetime.now(timezone.utc)).days

    return {
        "success": True,
        "data": {
            "plan": plan_key,
            "plan_name": plan_cfg["name"],
            "price_usd": plan_cfg["price_usd"],
            "patient_count": patient_count,
            "patient_limit": limit,
            "is_expired": is_expired,
            "days_left": days_left,
            "plan_expires_at": clinic.plan_expires_at.isoformat() if clinic and clinic.plan_expires_at else None,
        },
    }


# ─── Cobro automático con PayPal ──────────────────────────────────────────────

@router.get("/paypal/config")
async def paypal_config(user: CurrentUser):
    """Datos públicos para dibujar el botón de PayPal (el Client ID no es secreto)."""
    cfg = get_settings()
    if not cfg.paypal_enabled:
        return {"success": True, "data": {"enabled": False}}
    return {
        "success": True,
        "data": {
            "enabled": True,
            "env": cfg.paypal_env,
            "client_id": cfg.paypal_client_id,
            "plans": {"pro": cfg.paypal_plan_pro, "clinic": cfg.paypal_plan_clinic},
            "clinic_id": str(user.clinic_id),  # se envía a PayPal como custom_id
        },
    }


class PayPalConfirm(BaseModel):
    subscription_id: str


@router.post("/paypal/confirm")
async def paypal_confirm(
    body: PayPalConfirm,
    user: Annotated[object, require_permission("manage_settings")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Al volver de PayPal: consulta la suscripción a PayPal y activa el plan (no confía en el navegador)."""
    if not get_settings().paypal_enabled:
        raise HTTPException(status_code=503, detail="El pago con PayPal no está disponible.")
    clinic = await db.scalar(select(Clinic).where(Clinic.id == user.clinic_id))
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    try:
        sub = await paypal_service.get_subscription(body.subscription_id)
        plan = await paypal_service.activate_from_subscription(db, clinic, sub)
    except paypal_service.PayPalError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    await db.commit()
    return {"success": True, "data": {"plan": plan, "plan_expires_at": clinic.plan_expires_at.isoformat()}}


@router.post("/paypal/webhook")
async def paypal_webhook(request: Request, db: Annotated[AsyncSession, Depends(get_db)]):
    """Avisos de PayPal (pago aprobado, cancelación, etc.). Solo se aceptan si PayPal confirma la firma."""
    cfg = get_settings()
    if not cfg.paypal_enabled:
        raise HTTPException(status_code=503, detail="PayPal no está configurado.")
    try:
        event = await request.json()
    except ValueError:
        raise HTTPException(status_code=400, detail="Cuerpo inválido.")
    if not await paypal_service.verify_webhook(dict(request.headers), event):
        raise HTTPException(status_code=400, detail="Firma no válida.")

    event_id = str(event.get("id") or "")
    if not event_id:
        raise HTTPException(status_code=400, detail="Aviso sin identificador.")
    if await paypal_service.already_processed(db, event_id, str(event.get("event_type", ""))[:80]):
        await db.commit()
        return {"success": True, "data": "duplicado"}
    try:
        result = await paypal_service.handle_event(db, event)
    except paypal_service.PayPalError:
        # Se deshace el registro para que PayPal reintente el aviso más tarde.
        await db.rollback()
        logger.exception("Aviso de PayPal no aplicado")
        raise HTTPException(status_code=500, detail="No se pudo aplicar el aviso.")
    await db.commit()
    return {"success": True, "data": result}
