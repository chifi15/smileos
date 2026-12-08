import uuid
from types import SimpleNamespace as P

from app.services.calendar_matching import match_event, extract_phones, phone_key


def pat(first, last, phone=None, phone2=None):
    return P(id=uuid.uuid4(), first_name=first, last_name=last, phone=phone, phone_secondary=phone2)


def test_extract_phones():
    assert extract_phones("Tel: 8888-0000") == ["88880000"]
    assert extract_phones("+505 8888 0000 y (505) 7777-1111") == ["50588880000", "50577771111"]
    assert extract_phones("Cita 08/12/2026 a las 10") == []
    assert extract_phones(None, "") == []


def test_phone_match_wins_over_name():
    a = pat("María", "López", "8888-0000")
    b = pat("Carlos", "Ruiz", "7777-1111")
    m = match_event("Mari", "Tel 7777 1111", "Mari", [a, b])
    assert m.patient_id == b.id and m.method == "telefono" and m.confidence == 1.0


def test_phone_with_country_code_matches_8_digit_patient():
    a = pat("Ana", "Pérez", "88880000")
    m = match_event("Ana", "+505 8888-0000", "Ana", [a])
    assert m.patient_id == a.id and m.method == "telefono"


def test_two_names_match_patient_with_more_names():
    a = pat("María José", "López Pérez", "8888-0000")
    m = match_event("María López", None, "María López - limpieza", [a])
    assert m.patient_id == a.id and m.method == "nombre"
    m2 = match_event("Maria Perez", None, "x", [a])
    assert m2.patient_id == a.id


def test_typo_tolerated():
    a = pat("Carlos", "Ruiz")
    assert match_event("Carlso Ruiz", None, "x", [a]).patient_id == a.id


def test_single_word_does_not_match():
    a = pat("Carlos", "Ruiz")
    m = match_event("Carlos", None, "Carlos", [a])
    assert m.patient_id is None and m.method is None


def test_same_name_twice_is_ambiguous():
    a = pat("Juan", "Pérez", "8888-0000")
    b = pat("Juan", "Pérez", "7777-1111")
    m = match_event("Juan Pérez", None, "Juan Pérez", [a, b])
    assert m.patient_id is None and m.method == "ambiguo"
    assert set(m.candidates) == {a.id, b.id}


def test_phone_disambiguates_same_name():
    a = pat("Juan", "Pérez", "8888-0000")
    b = pat("Juan", "Pérez", "7777-1111")
    m = match_event("Juan Pérez", "cel 7777-1111", "Juan Pérez", [a, b])
    assert m.patient_id == b.id and m.method == "telefono"


def test_exact_name_beats_longer_name():
    a = pat("Juan", "Pérez")
    b = pat("Juan Carlos", "Pérez Mora")
    m = match_event("Juan Pérez", None, "Juan Pérez", [a, b])
    assert m.patient_id == a.id


def test_shared_phone_family_resolved_by_name():
    a = pat("Ana", "Gómez", "8888-0000")
    b = pat("Luis", "Gómez", "8888-0000")
    m = match_event("Luis Gómez", "8888 0000", "Luis Gómez", [a, b])
    assert m.patient_id == b.id


def test_event_phone_kept_when_no_patient():
    m = match_event("Desconocido Nuevo", "Cel 8123-4567", "x", [pat("A", "B")])
    assert m.patient_id is None and m.event_phone == "81234567"


def test_case_and_accents_are_ignored():
    a = pat("María José", "López Pérez")
    for title in ["maría lópez", "MARIA LOPEZ", "mAriA lOpEz", "maria lopez"]:
        assert match_event(title, None, title, [a]).patient_id == a.id, title


def test_extra_words_without_separator():
    a = pat("Juan Carlos", "Pérez Mora")
    for title in ["juan perez limpieza", "dra juan perez", "juan perez 3pm", "cita juan perez ortodoncia control"]:
        assert match_event(title, None, title, [a]).patient_id == a.id, title


def test_extra_words_do_not_create_false_match():
    a = pat("Juan", "Pérez")
    assert match_event("limpieza dental control", None, "limpieza dental control", [a]).patient_id is None


def test_connector_words_do_not_match_patient():
    a = pat("Petronila de la Cruz", "Gonzáles Alemán")
    for title in ["Hora de Gracia de la Santísima Virgen María", "de la", "misa de la virgen"]:
        assert match_event(title, None, title, [a]).patient_id is None, title


def test_name_with_particles_still_matches():
    a = pat("Petronila de la Cruz", "Gonzáles Alemán")
    for title in ["Petronila de la Cruz", "petronila gonzales", "Petronila Gonzáles Alemán"]:
        assert match_event(title, None, title, [a]).patient_id == a.id, title
