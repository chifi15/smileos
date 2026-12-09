"""Chat de soporte: cada clínica ve solo lo suyo y el administrador responde con su clave."""
import pytest

from app.core.config import get_settings

ADMIN = {"X-Admin-Secret": "clave-de-prueba"}


@pytest.fixture(autouse=True)
def _admin_secret(monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_secret", "clave-de-prueba")


def test_la_clinica_envia_y_ve_su_mensaje(clinic):
    r = clinic.post("/support/messages", json={"kind": "peticion", "body": "¿Pueden agregar recordatorios?"})
    assert r.status_code == 201, r.text
    msgs = clinic.get("/support/messages").json()["data"]
    assert len(msgs) == 1
    assert msgs[0]["sender"] == "clinic" and msgs[0]["kind"] == "peticion"
    assert msgs[0]["body"] == "¿Pueden agregar recordatorios?"


def test_mensaje_vacio_o_tipo_invalido_se_rechaza(clinic):
    assert clinic.post("/support/messages", json={"kind": "ayuda", "body": ""}).status_code == 422
    assert clinic.post("/support/messages", json={"kind": "ayuda", "body": "   "}).status_code == 422
    assert clinic.post("/support/messages", json={"kind": "respuesta", "body": "hola"}).status_code == 422


def test_una_clinica_no_ve_los_mensajes_de_otra(make_clinic):
    a, b = make_clinic("Clínica A"), make_clinic("Clínica B")
    a.post("/support/messages", json={"kind": "ayuda", "body": "secreto de A"})
    assert b.get("/support/messages").json()["data"] == []
    assert b.get("/support/unread").json()["data"]["unread"] == 0


def test_hay_que_iniciar_sesion(client):
    assert client.get("/api/v1/support/messages").status_code in (401, 403)
    assert client.post("/api/v1/support/messages", json={"kind": "ayuda", "body": "hola"}).status_code in (401, 403)


def test_el_panel_de_admin_exige_la_clave(client, clinic):
    assert client.get("/api/v1/admin/support/threads").status_code == 403
    assert client.get("/api/v1/admin/support/threads", headers={"X-Admin-Secret": "otra"}).status_code == 403
    assert client.post(f"/api/v1/admin/support/clinics/{clinic.clinic_id}/messages", json={"body": "hola"}).status_code == 403


def test_flujo_completo_clinica_admin_y_no_leidos(client, clinic):
    clinic.post("/support/messages", json={"kind": "problema", "body": "No me carga la agenda"})
    t = client.get("/api/v1/admin/support/threads", headers=ADMIN).json()["data"]
    mine = [x for x in t["threads"] if x["clinic_id"] == clinic.clinic_id]
    assert mine and mine[0]["unread"] == 1 and mine[0]["last_sender"] == "clinic"
    assert client.get("/api/v1/admin/support/unread", headers=ADMIN).json()["data"]["unread"] >= 1

    client.post(f"/api/v1/admin/support/clinics/{clinic.clinic_id}/read", headers=ADMIN)
    t = client.get("/api/v1/admin/support/threads", headers=ADMIN).json()["data"]
    assert [x for x in t["threads"] if x["clinic_id"] == clinic.clinic_id][0]["unread"] == 0

    r = client.post(f"/api/v1/admin/support/clinics/{clinic.clinic_id}/messages", json={"body": "Ya lo revisamos"}, headers=ADMIN)
    assert r.status_code == 201
    assert clinic.get("/support/unread").json()["data"]["unread"] == 1
    msgs = clinic.get("/support/messages").json()["data"]
    assert [m["sender"] for m in msgs] == ["clinic", "admin"]
    clinic.post("/support/read")
    assert clinic.get("/support/unread").json()["data"]["unread"] == 0


def test_responder_a_una_clinica_inexistente(client):
    r = client.post("/api/v1/admin/support/clinics/00000000-0000-0000-0000-000000000000/messages",
                    json={"body": "hola"}, headers=ADMIN)
    assert r.status_code == 404


def test_limite_de_mensajes_por_hora(clinic):
    for i in range(20):
        assert clinic.post("/support/messages", json={"kind": "ayuda", "body": f"m{i}"}).status_code == 201
    assert clinic.post("/support/messages", json={"kind": "ayuda", "body": "uno más"}).status_code == 429
