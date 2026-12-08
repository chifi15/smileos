"""Una clínica nunca debe ver ni tocar datos de otra."""
from datetime import date, datetime, timedelta, timezone


def _patient(clinic, first="Luis", last="Privado"):
    r = clinic.post("/patients", json={"first_name": first, "last_name": last})
    assert r.status_code == 201, r.text
    return r.json()["data"]


def test_no_ve_pacientes_de_otra_clinica(make_clinic):
    a, b = make_clinic("A"), make_clinic("B")
    pa = _patient(a, "Secreto", "DeClinicaA")
    assert b.get(f"/patients/{pa['id']}").status_code in (403, 404)
    assert pa["id"] not in b.get("/patients").text
    assert pa["id"] not in b.get("/patients/search", params={"q": "secreto"}).text


def test_no_agenda_cita_con_paciente_de_otra_clinica(make_clinic):
    a, b = make_clinic("A"), make_clinic("B")
    pa = _patient(a)
    when = (datetime.now(timezone.utc) + timedelta(days=4)).replace(hour=15, minute=0, second=0, microsecond=0)
    r = b.post("/appointments", json={
        "patient_id": pa["id"], "dentist_id": b.user_id,
        "scheduled_at": when.isoformat(), "duration_minutes": 30, "appointment_type": "control",
    })
    assert r.status_code in (400, 403, 404, 422), r.text


def test_no_registra_cobro_a_paciente_de_otra_clinica(make_clinic):
    a, b = make_clinic("A"), make_clinic("B")
    pa = _patient(a)
    r = b.post("/finances", json={
        "type": "ingreso", "category": "consulta", "description": "Intento cruzado",
        "original_amount": 100, "patient_id": pa["id"],
        "transaction_date": date.today().isoformat(),
    })
    assert r.status_code in (400, 403, 404, 422), r.text


def test_cobros_y_citas_de_una_clinica_no_aparecen_en_otra(make_clinic):
    a, b = make_clinic("A"), make_clinic("B")
    hoy = date.today()
    ra = a.post("/finances", json={
        "type": "ingreso", "category": "consulta", "description": "Solo de A",
        "original_amount": 700, "transaction_date": hoy.isoformat(),
    })
    assert ra.status_code == 201, ra.text
    sb = b.get("/finances/summary", params={"year": hoy.year, "month": hoy.month}).json()["data"]
    assert float(sb["ingresos_brutos"]) == 0
    assert "Solo de A" not in b.get("/finances", params={"year": hoy.year, "month": hoy.month}).text
