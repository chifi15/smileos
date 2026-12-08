"""Cobro automático con PayPal: se simula a PayPal (sin red) y se prueba lo nuestro."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import get_settings
from app.services import paypal_service


@pytest.fixture()
def paypal(monkeypatch):
    cfg = get_settings()
    for k, v in {
        "paypal_client_id": "cid", "paypal_client_secret": "sec", "paypal_webhook_id": "wh",
        "paypal_plan_pro": "P-PRO", "paypal_plan_clinic": "P-CLINIC",
    }.items():
        monkeypatch.setattr(cfg, k, v)

    class Fake:
        subs: dict = {}
        calls = 0
        signature_ok = True

    async def fake_get(sub_id):
        Fake.calls += 1
        if sub_id not in Fake.subs:
            raise paypal_service.PayPalError("PayPal no reconoce esa suscripción.")
        return Fake.subs[sub_id]

    async def fake_verify(headers, event):
        return Fake.signature_ok

    monkeypatch.setattr(paypal_service, "get_subscription", fake_get)
    monkeypatch.setattr(paypal_service, "verify_webhook", fake_verify)
    Fake.subs, Fake.calls, Fake.signature_ok = {}, 0, True
    return Fake


def _sub(clinic, plan_id="P-PRO", status="ACTIVE", days=30):
    sid = "I-" + uuid.uuid4().hex[:10].upper()
    nxt = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat().replace("+00:00", "Z")
    return sid, {"id": sid, "plan_id": plan_id, "status": status, "custom_id": clinic.clinic_id,
                 "billing_info": {"next_billing_time": nxt}}


def _event(event_type, sub_id, event_id=None):
    resource = {"billing_agreement_id": sub_id} if event_type.startswith("PAYMENT.") else {"id": sub_id}
    return {"id": event_id or "WH-" + uuid.uuid4().hex[:12], "event_type": event_type, "resource": resource}


def _plan(clinic):
    return clinic.get("/billing/plan").json()["data"]


def test_config_desactivada_sin_credenciales(clinic):
    assert clinic.get("/billing/paypal/config").json()["data"]["enabled"] is False


def test_config_activada_entrega_planes_y_clinica(clinic, paypal):
    d = clinic.get("/billing/paypal/config").json()["data"]
    assert d["enabled"] and d["plans"] == {"pro": "P-PRO", "clinic": "P-CLINIC"}
    assert d["clinic_id"] == clinic.clinic_id and "secret" not in str(d).lower()


def test_confirmar_activa_el_plan_con_vencimiento(clinic, paypal):
    sid, sub = _sub(clinic, "P-PRO")
    paypal.subs[sid] = sub
    r = clinic.post("/billing/paypal/confirm", json={"subscription_id": sid})
    assert r.status_code == 200, r.text
    p = _plan(clinic)
    assert p["plan"] == "pro" and not p["is_expired"] and p["days_left"] >= 30


def test_confirmar_rechaza_suscripcion_de_otra_clinica(make_clinic, paypal):
    a, b = make_clinic("A"), make_clinic("B")
    sid, sub = _sub(a)
    paypal.subs[sid] = sub
    r = b.post("/billing/paypal/confirm", json={"subscription_id": sid})
    assert r.status_code == 400
    assert _plan(b)["plan"] == "free"


@pytest.mark.parametrize("plan_id,status", [("P-DESCONOCIDO", "ACTIVE"), ("P-PRO", "CANCELLED"), ("P-PRO", "APPROVAL_PENDING")])
def test_confirmar_rechaza_plan_desconocido_o_no_activo(clinic, paypal, plan_id, status):
    sid, sub = _sub(clinic, plan_id, status)
    paypal.subs[sid] = sub
    assert clinic.post("/billing/paypal/confirm", json={"subscription_id": sid}).status_code == 400
    assert _plan(clinic)["plan"] == "free"


def test_confirmar_rechaza_suscripcion_inexistente(clinic, paypal):
    assert clinic.post("/billing/paypal/confirm", json={"subscription_id": "I-NOEXISTE"}).status_code == 400


def test_webhook_con_firma_invalida_se_rechaza(client, clinic, paypal):
    sid, sub = _sub(clinic)
    paypal.subs[sid] = sub
    paypal.signature_ok = False
    r = client.post("/api/v1/billing/paypal/webhook", json=_event("BILLING.SUBSCRIPTION.ACTIVATED", sid))
    assert r.status_code == 400
    assert _plan(clinic)["plan"] == "free"


def test_webhook_activa_y_no_repite_el_mismo_aviso(client, clinic, paypal):
    sid, sub = _sub(clinic, "P-CLINIC")
    paypal.subs[sid] = sub
    ev = _event("PAYMENT.SALE.COMPLETED", sid)
    assert client.post("/api/v1/billing/paypal/webhook", json=ev).status_code == 200
    assert _plan(clinic)["plan"] == "clinic"
    llamadas = paypal.calls
    r = client.post("/api/v1/billing/paypal/webhook", json=ev)
    assert r.status_code == 200 and r.json()["data"] == "duplicado"
    assert paypal.calls == llamadas  # el duplicado no volvió a consultar ni a aplicar nada


def test_webhook_renovacion_extiende_el_vencimiento(client, clinic, paypal):
    sid, sub = _sub(clinic, days=5)
    paypal.subs[sid] = sub
    clinic.post("/billing/paypal/confirm", json={"subscription_id": sid})
    antes = _plan(clinic)["days_left"]
    nxt = (datetime.now(timezone.utc) + timedelta(days=35)).isoformat().replace("+00:00", "Z")
    sub["billing_info"]["next_billing_time"] = nxt
    client.post("/api/v1/billing/paypal/webhook", json=_event("PAYMENT.SALE.COMPLETED", sid))
    assert _plan(clinic)["days_left"] > antes + 25


def test_webhook_suspendida_quita_el_plan(client, clinic, paypal):
    sid, sub = _sub(clinic)
    paypal.subs[sid] = sub
    clinic.post("/billing/paypal/confirm", json={"subscription_id": sid})
    sub["status"] = "SUSPENDED"
    client.post("/api/v1/billing/paypal/webhook", json=_event("BILLING.SUBSCRIPTION.SUSPENDED", sid))
    p = _plan(clinic)
    assert p["plan"] == "free" and p["is_expired"]


def test_webhook_cancelada_conserva_lo_ya_pagado(client, clinic, paypal):
    sid, sub = _sub(clinic)
    paypal.subs[sid] = sub
    clinic.post("/billing/paypal/confirm", json={"subscription_id": sid})
    sub["status"] = "CANCELLED"
    client.post("/api/v1/billing/paypal/webhook", json=_event("BILLING.SUBSCRIPTION.CANCELLED", sid))
    assert _plan(clinic)["plan"] == "pro"


def test_webhook_reactivada_vuelve_a_activar(client, clinic, paypal):
    sid, sub = _sub(clinic)
    paypal.subs[sid] = sub
    clinic.post("/billing/paypal/confirm", json={"subscription_id": sid})
    client.post("/api/v1/billing/paypal/webhook", json=_event("BILLING.SUBSCRIPTION.SUSPENDED", sid))
    assert _plan(clinic)["plan"] == "free"
    client.post("/api/v1/billing/paypal/webhook", json=_event("BILLING.SUBSCRIPTION.RE-ACTIVATED", sid))
    assert _plan(clinic)["plan"] == "pro"


def test_webhook_de_otros_eventos_se_ignora_sin_consultar(client, clinic, paypal):
    antes = paypal.calls
    r = client.post("/api/v1/billing/paypal/webhook", json={
        "id": "WH-OTRO-1", "event_type": "CHECKOUT.ORDER.APPROVED", "resource": {"id": "ORDER-123"}})
    assert r.status_code == 200 and r.json()["data"] == "ignorado"
    assert paypal.calls == antes
