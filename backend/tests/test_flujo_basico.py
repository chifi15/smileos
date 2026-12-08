"""Flujo central: registro → paciente → cita → cobro."""
from datetime import date, datetime, timedelta, timezone


def _patient(clinic, first="Ana", last="Prueba", **extra):
    r = clinic.post("/patients", json={"first_name": first, "last_name": last, **extra})
    assert r.status_code == 201, r.text
    return r.json()["data"]


def _slot(days=3, hour=15):
    d = datetime.now(timezone.utc) + timedelta(days=days)
    return d.replace(hour=hour, minute=0, second=0, microsecond=0)


def test_registro_inicia_sesion_y_devuelve_usuario(client, clinic):
    r = client.post("/api/v1/auth/login", json={"email": clinic.email, "password": clinic.password})
    assert r.status_code == 200
    assert r.json()["data"]["user"]["email"] == clinic.email
    me = clinic.get("/auth/me")
    assert me.status_code == 200
    assert me.json()["data"]["clinic_id"] == clinic.clinic_id


def test_registro_rechaza_contrasena_debil_y_correo_repetido(client, clinic):
    base = {"clinic_name": "X Clinica", "full_name": "Dr X", "email": "nuevo@example.com"}
    r = client.post("/api/v1/auth/register", json={**base, "password": "corta", "confirm_password": "corta"})
    assert r.status_code == 422
    r = client.post("/api/v1/auth/register", json={
        **base, "email": clinic.email, "password": "Clave1234", "confirm_password": "Clave1234"})
    assert r.status_code in (400, 409, 422)


def test_login_con_clave_incorrecta_falla(client, clinic):
    r = client.post("/api/v1/auth/login", json={"email": clinic.email, "password": "Incorrecta1"})
    assert r.status_code == 401


def test_rutas_protegidas_exigen_sesion(client):
    assert client.get("/api/v1/patients").status_code in (401, 403)
    assert client.get("/api/v1/appointments").status_code in (401, 403)
    assert client.get("/api/v1/finances/summary?year=2026&month=1").status_code in (401, 403)


def test_crear_y_buscar_paciente(clinic):
    p = _patient(clinic, "María", "Gómez", phone="88887777", gender="F")
    assert p["id"]
    got = clinic.get(f"/patients/{p['id']}")
    assert got.status_code == 200
    found = clinic.get("/patients/search", params={"q": "gomez"})
    assert found.status_code == 200
    assert p["id"] in found.text


def test_crear_cita_para_paciente(clinic):
    p = _patient(clinic)
    r = clinic.post("/appointments", json={
        "patient_id": p["id"], "dentist_id": clinic.user_id,
        "scheduled_at": _slot().isoformat(), "duration_minutes": 30,
        "appointment_type": "control",
    })
    assert r.status_code == 201, r.text
    appt = r.json()["data"]
    assert clinic.get(f"/appointments/{appt['id']}").status_code == 200
    assert clinic.post(f"/appointments/{appt['id']}/confirm").status_code == 200
    assert clinic.post(f"/appointments/{appt['id']}/cancel", json={}).status_code in (200, 422)


def test_cobro_suma_en_el_resumen_del_mes(clinic):
    p = _patient(clinic)
    hoy = date.today()
    r = clinic.post("/finances", json={
        "type": "ingreso", "category": "consulta", "description": "Consulta de prueba",
        "original_amount": 500, "original_currency": "NIO", "patient_id": p["id"],
        "transaction_date": hoy.isoformat(),
    })
    assert r.status_code == 201, r.text
    assert float(r.json()["data"]["amount_cordobas"]) == 500
    s = clinic.get("/finances/summary", params={"year": hoy.year, "month": hoy.month})
    assert s.status_code == 200
    assert float(s.json()["data"]["ingresos_brutos"]) == 500
