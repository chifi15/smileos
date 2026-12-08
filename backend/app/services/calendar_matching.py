"""Vincula eventos de Google Calendar con pacientes de SmileOS.

Orden de prioridad:
1. Teléfono escrito en la descripción (o título) del evento, comparado con el teléfono
   principal/alternativo de cada paciente (se comparan los últimos 8 dígitos).
2. Nombre del título del evento: acepta "nombre + apellido" aunque el paciente tenga
   nombres/apellidos adicionales, y tolera errores de escritura.
3. Si hay varios pacientes igual de probables, NO se elige uno: se devuelven como candidatos
   para que el usuario escoja.
"""
import re
import unicodedata
import uuid
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Any, Iterable

NAME_THRESHOLD = 0.75      # similitud mínima para considerar un nombre
TIE_TOLERANCE = 0.02       # diferencia máxima para considerar "igual de probables"
TOKEN_THRESHOLD = 0.85     # similitud mínima por palabra (tolera typos)
MAX_CANDIDATES = 5

_DATE_RE = re.compile(r"\b\d{1,4}[/\-.]\d{1,2}[/\-.]\d{1,4}\b")
_PHONE_RE = re.compile(r"\+?\d[\d\s\-().]{6,}\d")


@dataclass
class Match:
    patient_id: uuid.UUID | None = None
    confidence: float | None = None
    method: str | None = None          # "telefono" | "nombre" | "ambiguo" | None
    candidates: list[uuid.UUID] = field(default_factory=list)
    event_phone: str | None = None     # teléfono que venía en el evento (para recordatorios)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFD", text or "").encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", text)).strip()


def phone_digits(text: str | None) -> str:
    return re.sub(r"\D", "", text or "")


def phone_key(text: str | None) -> str | None:
    """Últimos 8 dígitos (número nicaragüense sin código de país); None si es muy corto."""
    d = phone_digits(text)
    return d[-8:] if len(d) >= 8 else None


def extract_phones(*texts: str | None) -> list[str]:
    """Teléfonos (8-13 dígitos, solo dígitos) encontrados en los textos, sin contar fechas."""
    found: list[str] = []
    for t in texts:
        if not t:
            continue
        clean = _DATE_RE.sub(" ", t)
        for m in _PHONE_RE.finditer(clean):
            d = phone_digits(m.group(0))
            if 8 <= len(d) <= 13 and d not in found:
                found.append(d)
    return found


def _attr(p: Any, name: str):
    return getattr(p, name, None)


_FILLER = {"dr", "dra", "doc", "sr", "sra", "srta", "lic", "cita", "paciente", "pcte", "px"}


# Palabras de enlace de los nombres ("María de los Ángeles", "Petronila de la Cruz"): no identifican
# a nadie por sí solas, así que no cuentan para decidir si un evento es de un paciente.
_PARTICLES = {"de", "del", "la", "las", "los", "el", "y", "e"}


def _meaningful(tokens: list[str]) -> int:
    return sum(1 for t in tokens if t not in _PARTICLES)


def _clean_tokens(text: str) -> list[str]:
    """Palabras del texto sin tildes/mayúsculas, sin tratamientos (Dr., Sra.), horas ni números sueltos."""
    return [t for t in normalize(text).split() if t not in _FILLER and not t.isdigit()]


def _score_tokens(ev: list[str], patient: Any) -> float:
    """Similitud 0..1 entre una lista de palabras del evento y el nombre del paciente."""
    if len(ev) < 2 or _meaningful(ev) < 2:
        return 0.0
    full = normalize(f"{_attr(patient, 'first_name')} {_attr(patient, 'last_name')}")
    ptoks = full.split()
    if not ptoks:
        return 0.0
    joined_ev = " ".join(ev)

    score = SequenceMatcher(None, joined_ev, full).ratio()
    if len(ptoks) >= 2:
        score = max(score, SequenceMatcher(None, joined_ev, f"{ptoks[0]} {ptoks[-1]}").ratio())

    # Contención: cada palabra del evento debe estar (casi) en el nombre completo del paciente.
    used: set[int] = set()
    ratios: list[float] = []
    for et in ev:
        best, best_i = 0.0, -1
        for i, pt in enumerate(ptoks):
            if i in used:
                continue
            r = 1.0 if et == pt else SequenceMatcher(None, et, pt).ratio()
            if r > best:
                best, best_i = r, i
        if best < TOKEN_THRESHOLD:
            ratios = []
            break
        used.add(best_i)
        ratios.append(best)
    if ratios:
        score = max(score, 0.93 * (sum(ratios) / len(ratios)))
    return score


def name_score(event_name: str, patient: Any) -> float:
    """0..1. No distingue mayúsculas ni tildes. Si el título trae palabras extra sin separador
    ("juan perez limpieza", "dra maria lopez 3pm") prueba también tramos de 2 a 4 palabras.
    Un nombre de una sola palabra no se vincula (demasiado ambiguo)."""
    toks = _clean_tokens(event_name)
    if len(toks) < 2 or _meaningful(toks) < 2:
        return 0.0
    best = _score_tokens(toks, patient)
    n = len(toks)
    if n > 2:
        for size in range(2, min(4, n - 1) + 1):
            for i in range(0, n - size + 1):
                best = max(best, _score_tokens(toks[i:i + size], patient))
    return best


def _patient_phone_keys(p: Any) -> set[str]:
    return {k for k in (phone_key(_attr(p, "phone")), phone_key(_attr(p, "phone_secondary"))) if k}


def match_event(event_name: str, description: str | None, summary: str | None,
                patients: Iterable[Any]) -> Match:
    """`patients`: objetos con id, first_name, last_name, phone, phone_secondary."""
    patients = list(patients)
    phones = extract_phones(description, summary)
    result = Match(event_phone=phones[0] if phones else None)

    # 1) Por teléfono
    if phones:
        keys = {phone_key(p) for p in phones}
        hits = [p for p in patients if _patient_phone_keys(p) & keys]
        if len(hits) == 1:
            result.patient_id, result.confidence, result.method = hits[0].id, 1.0, "telefono"
            return result
        if len(hits) > 1:
            # Varios pacientes comparten el teléfono (p. ej. familia): desempata el nombre.
            scored = sorted(((name_score(event_name, p), p) for p in hits), key=lambda x: -x[0])
            top = scored[0][0]
            ties = [p for s, p in scored if top >= NAME_THRESHOLD and s >= top - TIE_TOLERANCE]
            if top >= NAME_THRESHOLD and len(ties) == 1:
                result.patient_id, result.confidence, result.method = ties[0].id, min(1.0, top), "telefono"
                return result
            result.method = "ambiguo"
            result.candidates = [p.id for p in hits][:MAX_CANDIDATES]
            return result

    # 2) Por nombre
    scored = sorted(((name_score(event_name, p), p) for p in patients), key=lambda x: -x[0])
    if not scored or scored[0][0] < NAME_THRESHOLD:
        return result
    top = scored[0][0]
    ties = [p for s, p in scored if s >= top - TIE_TOLERANCE]
    if len(ties) == 1:
        result.patient_id, result.confidence, result.method = ties[0].id, top, "nombre"
    else:
        result.method = "ambiguo"
        result.candidates = [p.id for p in ties][:MAX_CANDIDATES]
    return result
