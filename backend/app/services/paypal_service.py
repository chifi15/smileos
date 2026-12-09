"""Cobro automático con PayPal Suscripciones.

La tarjeta del cliente nunca pasa por smileos: el cliente paga en PayPal y PayPal nos avisa.
Aquí solo (1) consultamos a PayPal el estado real de una suscripción, (2) verificamos que los
avisos (webhooks) vengan de PayPal y (3) aplicamos el plan a la clínica.
"""
import logging
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import get_settings
from app.models.clinic import Clinic, ClinicSettings, PayPalEvent

logger = logging.getLogger(__name__)

GRACE_DAYS = 3  # días de gracia después de la fecha del próximo cobro
FALLBACK_DAYS = 33


class PayPalError(Exception):
    pass


async def _token(client: httpx.AsyncClient) -> str:
    cfg = get_settings()
    r = await client.post(
        f"{cfg.paypal_api_base}/v1/oauth2/token",
        data={"grant_type": "client_credentials"},
        auth=(cfg.paypal_client_id, cfg.paypal_client_secret),
    )
    if r.status_code != 200:
        raise PayPalError("No se pudo autenticar con PayPal.")
    return r.json()["access_token"]


async def get_subscription(subscription_id: str) -> dict:
    """Estado real de una suscripción, consultado directamente a PayPal."""
    cfg = get_settings()
    async with httpx.AsyncClient(timeout=15) as client:
        token = await _token(client)
        r = await client.get(
            f"{cfg.paypal_api_base}/v1/billing/subscriptions/{subscription_id}",
            headers={"Authorization": f"Bearer {token}"},
        )
    if r.status_code != 200:
        raise PayPalError("PayPal no reconoce esa suscripción.")
    return r.json()


async def get_sale(sale_id: str) -> dict:
    """Detalle de un cobro (monto y suscripción a la que pertenece), consultado a PayPal."""
    cfg = get_settings()
    async with httpx.AsyncClient(timeout=15) as client:
        token = await _token(client)
        r = await client.get(
            f"{cfg.paypal_api_base}/v1/payments/sale/{sale_id}",
            headers={"Authorization": f"Bearer {token}"},
        )
    if r.status_code != 200:
        raise PayPalError("PayPal no reconoce ese cobro.")
    return r.json()


async def verify_webhook(headers: dict, event: dict) -> bool:
    """Confirma con PayPal que el aviso es auténtico (firma verificada por ellos)."""
    cfg = get_settings()
    h = {k.lower(): v for k, v in headers.items()}
    needed = ["paypal-auth-algo", "paypal-cert-url", "paypal-transmission-id",
              "paypal-transmission-sig", "paypal-transmission-time"]
    if not cfg.paypal_enabled or any(k not in h for k in needed):
        return False
    payload = {
        "auth_algo": h["paypal-auth-algo"],
        "cert_url": h["paypal-cert-url"],
        "transmission_id": h["paypal-transmission-id"],
        "transmission_sig": h["paypal-transmission-sig"],
        "transmission_time": h["paypal-transmission-time"],
        "webhook_id": cfg.paypal_webhook_id,
        "webhook_event": event,
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            token = await _token(client)
            r = await client.post(
                f"{cfg.paypal_api_base}/v1/notifications/verify-webhook-signature",
                json=payload, headers={"Authorization": f"Bearer {token}"},
            )
    except (httpx.HTTPError, PayPalError):
        logger.exception("No se pudo verificar la firma del webhook de PayPal")
        return False
    return r.status_code == 200 and r.json().get("verification_status") == "SUCCESS"


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def expiry_from_subscription(sub: dict) -> datetime:
    """Vence unos días después del próximo cobro previsto (margen para reintentos)."""
    nxt = _parse_dt((sub.get("billing_info") or {}).get("next_billing_time"))
    if nxt:
        return nxt + timedelta(days=GRACE_DAYS)
    return datetime.now(timezone.utc) + timedelta(days=FALLBACK_DAYS)


async def apply_plan(db: AsyncSession, clinic: Clinic, plan: str, expires_at: datetime | None) -> None:
    from app.api.v1.settings import PLAN_FEATURES  # evita importación circular

    clinic.plan = plan
    clinic.plan_expires_at = expires_at
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic.id))
    if cs is not None:
        cs.features = PLAN_FEATURES.get(plan, [])
        flag_modified(cs, "features")


async def activate_from_subscription(db: AsyncSession, clinic: Clinic, sub: dict) -> str:
    """Valida la suscripción contra lo que esperamos y activa el plan. Devuelve el plan aplicado."""
    cfg = get_settings()
    plan = cfg.paypal_plan_map.get(sub.get("plan_id", ""))
    if not plan:
        raise PayPalError("Ese plan de PayPal no corresponde a ningún plan de smileos.")
    if sub.get("custom_id") != str(clinic.id):
        raise PayPalError("Esa suscripción pertenece a otra clínica.")
    if sub.get("status") not in ("ACTIVE", "APPROVED"):
        raise PayPalError(f"La suscripción no está activa (estado: {sub.get('status')}).")
    clinic.paypal_subscription_id = sub["id"]
    await apply_plan(db, clinic, plan, expiry_from_subscription(sub))
    return plan


async def already_processed(db: AsyncSession, event_id: str, event_type: str) -> bool:
    """Registra el aviso. Devuelve True si ya se había procesado antes."""
    res = await db.execute(
        pg_insert(PayPalEvent).values(event_id=event_id, event_type=event_type)
        .on_conflict_do_nothing(index_elements=["event_id"]).returning(PayPalEvent.event_id)
    )
    return res.scalar_one_or_none() is None


ACTIVATING = {"BILLING.SUBSCRIPTION.ACTIVATED", "BILLING.SUBSCRIPTION.RE-ACTIVATED",
              "BILLING.SUBSCRIPTION.RENEWED", "PAYMENT.SALE.COMPLETED"}
ENDING = {"BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED"}
CANCELLING = {"BILLING.SUBSCRIPTION.CANCELLED"}
REFUNDING = {"PAYMENT.SALE.REFUNDED", "PAYMENT.SALE.REVERSED"}  # reembolso o contracargo


def _amount(value) -> float:
    try:
        return float((value or {}).get("total") or 0)
    except (TypeError, ValueError):
        return 0.0


async def _handle_refund(db: AsyncSession, event: dict) -> str:
    """Reembolso total o contracargo: la clínica pierde el plan ya. Un reembolso parcial no lo toca."""
    resource = event.get("resource") or {}
    sale_id = resource.get("sale_id") or resource.get("id")
    if not sale_id:
        return "ignorado"
    sale = await get_sale(sale_id)
    sub_id = sale.get("billing_agreement_id")
    if not sub_id:
        return "ignorado"  # no es un cobro de suscripción
    clinic = await db.scalar(select(Clinic).where(Clinic.paypal_subscription_id == sub_id))
    if clinic is None:
        return "clinica_desconocida"
    if event.get("event_type") == "PAYMENT.SALE.REFUNDED" and _amount(resource.get("amount")) < _amount(sale.get("amount")):
        return "reembolso_parcial"
    clinic.plan_expires_at = datetime.now(timezone.utc)
    return "reembolsado"


async def handle_event(db: AsyncSession, event: dict) -> str:
    """Aplica un aviso ya verificado. Siempre consulta a PayPal el estado real de la suscripción."""
    etype = event.get("event_type", "")
    if etype in REFUNDING:
        return await _handle_refund(db, event)
    if etype not in ACTIVATING | ENDING | CANCELLING:
        return "ignorado"  # cualquier otro evento de PayPal no nos interesa
    resource = event.get("resource") or {}
    sub_id = resource.get("billing_agreement_id") if etype.startswith("PAYMENT.") else resource.get("id")
    if not sub_id:
        return "ignorado"

    clinic = await db.scalar(select(Clinic).where(Clinic.paypal_subscription_id == sub_id))
    sub = await get_subscription(sub_id)
    if clinic is None:
        cid = sub.get("custom_id") or ""
        try:
            clinic = await db.scalar(select(Clinic).where(Clinic.id == uuid.UUID(cid)))
        except ValueError:
            clinic = None
    if clinic is None:
        return "clinica_desconocida"

    if etype in ACTIVATING:
        await activate_from_subscription(db, clinic, sub)
        return "activado"
    if etype in ENDING:
        clinic.plan_expires_at = datetime.now(timezone.utc)
        return "vencido"
    if etype in CANCELLING:
        # Ya pagó el período actual: conserva el plan hasta su vencimiento, sin renovarse.
        return "cancelado_sin_renovar"
    return "ignorado"
