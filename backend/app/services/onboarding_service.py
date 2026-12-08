"""Onboarding de clínicas nuevas: catálogo base de procedimientos y estado de la guía de primeros pasos."""
import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.appointment import Appointment
from app.models.clinic import ClinicSettings, WorkingHours
from app.models.patient import Patient
from app.models.treatment import ProcedureCatalog
from app.models.user import User

# (nombre, categoría, duración en minutos). Sin precios: cada clínica pone los suyos.
DEFAULT_PROCEDURES: list[tuple[str, str, int]] = [
    ("Consulta de valoración", "Diagnóstico y prevención", 30),
    ("Radiografía periapical", "Diagnóstico y prevención", 15),
    ("Radiografía panorámica", "Diagnóstico y prevención", 15),
    ("Profilaxis (limpieza dental)", "Diagnóstico y prevención", 45),
    ("Aplicación de flúor", "Diagnóstico y prevención", 20),
    ("Sellante de fosas y fisuras", "Diagnóstico y prevención", 30),
    ("Resina compuesta (obturación)", "Operatoria", 45),
    ("Reconstrucción de muñón", "Operatoria", 60),
    ("Endodoncia unirradicular", "Endodoncia", 60),
    ("Endodoncia multirradicular", "Endodoncia", 90),
    ("Extracción simple", "Cirugía", 30),
    ("Extracción quirúrgica", "Cirugía", 60),
    ("Extracción de tercer molar (cordal)", "Cirugía", 60),
    ("Raspado y alisado radicular", "Periodoncia", 60),
    ("Blanqueamiento dental", "Estética", 60),
    ("Carilla", "Estética", 60),
    ("Corona", "Prótesis", 60),
    ("Prótesis removible", "Prótesis", 60),
    ("Colocación de implante", "Implantes", 90),
    ("Colocación de brackets", "Ortodoncia", 90),
    ("Control de ortodoncia", "Ortodoncia", 30),
    ("Pulpotomía", "Odontopediatría", 40),
    ("Extracción de diente temporal", "Odontopediatría", 20),
]


async def seed_default_procedures(db: AsyncSession, clinic_id: uuid.UUID) -> int:
    """Crea el catálogo base en una clínica nueva (solo si aún no tiene procedimientos)."""
    existing = await db.scalar(
        select(func.count()).select_from(ProcedureCatalog).where(ProcedureCatalog.clinic_id == clinic_id)
    )
    if existing:
        return 0
    for i, (name, category, minutes) in enumerate(DEFAULT_PROCEDURES):
        db.add(ProcedureCatalog(
            clinic_id=clinic_id,
            name=name,
            category=category,
            default_duration_minutes=minutes,
            default_price=None,
            sort_order=i,
            is_active=True,
            is_system=False,
        ))
    await db.flush()
    return len(DEFAULT_PROCEDURES)


async def get_onboarding_status(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    async def count(model, *conds) -> int:
        return int(await db.scalar(select(func.count()).select_from(model).where(*conds)) or 0)

    proc_total = await count(ProcedureCatalog, ProcedureCatalog.clinic_id == clinic_id, ProcedureCatalog.is_active.is_(True))
    proc_priced = await count(
        ProcedureCatalog,
        ProcedureCatalog.clinic_id == clinic_id,
        ProcedureCatalog.is_active.is_(True),
        ProcedureCatalog.default_price.is_not(None),
        ProcedureCatalog.default_price > 0,
    )
    hours = await count(WorkingHours, WorkingHours.clinic_id == clinic_id)
    patients = await count(Patient, Patient.clinic_id == clinic_id, Patient.is_active.is_(True))
    appointments = await count(Appointment, Appointment.clinic_id == clinic_id, Appointment.deleted_at.is_(None))
    users = await count(User, User.clinic_id == clinic_id, User.is_active.is_(True))
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id))
    calendar_connected = bool(cs and (cs.ical_url or cs.google_refresh_token))

    steps = [
        {
            "key": "catalog",
            "title": "Revisa tu catálogo y pon tus precios",
            "description": "Ya cargamos los procedimientos más comunes. Ajusta los nombres y escribe el precio de cada uno.",
            "href": "/settings#catalogo",
            "done": proc_priced > 0,
            "optional": False,
            "detail": f"{proc_priced} de {proc_total} con precio",
        },
        {
            "key": "hours",
            "title": "Configura tu horario de atención",
            "description": "Los días y horas en que atiendes. Se usa en la agenda y en la reserva en línea.",
            "href": "/settings#horario",
            "done": hours > 0,
            "optional": False,
        },
        {
            "key": "patient",
            "title": "Registra tu primer paciente",
            "description": "Guarda su nombre, sexo, fecha de nacimiento y teléfono. Con eso salen bien los recordatorios.",
            "href": "/patients/new",
            "done": patients > 0,
            "optional": False,
        },
        {
            "key": "appointment",
            "title": "Agenda tu primera cita",
            "description": "Crea una cita en la agenda y revisa cómo se ve el día.",
            "href": "/appointments",
            "done": appointments > 0,
            "optional": False,
        },
        {
            "key": "team",
            "title": "Invita a tu equipo",
            "description": "Crea usuarios para tu asistente o para otros doctores, cada uno con su rol.",
            "href": "/settings#usuarios",
            "done": users > 1,
            "optional": True,
        },
        {
            "key": "calendar",
            "title": "Conecta tu Google Calendar",
            "description": "Si ya llevas tu agenda en Google, tráela para ver tus citas y mandar recordatorios.",
            "href": "/settings#calendar",
            "done": calendar_connected,
            "optional": True,
        },
    ]
    required = [s for s in steps if not s["optional"]]
    return {
        "steps": steps,
        "required_total": len(required),
        "required_done": sum(1 for s in required if s["done"]),
        "all_required_done": all(s["done"] for s in required),
        "generated_at": datetime.utcnow().isoformat(),
    }
