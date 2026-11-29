"""
Servicio de Dashboard — agrega KPIs en tiempo real desde la base de datos.
Todas las consultas están aisladas por clinic_id; sin caché por ahora (v0.1).
"""
import logging
import uuid
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

logger = logging.getLogger("smileos")

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case, and_, or_, cast, Date, extract
from sqlalchemy.orm import selectinload

from app.models.appointment import Appointment
from app.models.calendar import CalendarEvent
from app.models.patient import Patient
from app.models.treatment import TreatmentPlan
from app.models.rewards import RewardsAccount
from app.models.finance import FinanceTransaction
from app.models.costos import CostProduct

CLINIC_TZ = ZoneInfo("America/Managua")


def _patient_full_name():
    """Patient.full_name es una @property de Python; en SQL hay que concatenar."""
    return func.concat(Patient.first_name, " ", Patient.last_name).label("full_name")


def _today_range_utc() -> tuple[datetime, datetime]:
    """Medianoche a medianoche en zona horaria de la clínica, convertido a UTC."""
    now_local = datetime.now(CLINIC_TZ)
    day_start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end_local = day_start_local + timedelta(days=1)
    return day_start_local.astimezone(timezone.utc), day_end_local.astimezone(timezone.utc)


def _month_start_utc() -> datetime:
    now_local = datetime.now(CLINIC_TZ)
    month_start_local = now_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return month_start_local.astimezone(timezone.utc)


async def get_today_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Desglose de citas del día por estado."""
    day_start, day_end = _today_range_utc()

    rows = await db.execute(
        select(
            Appointment.status,
            func.count(Appointment.id).label("count"),
        )
        .where(
            Appointment.clinic_id == clinic_id,
            Appointment.scheduled_at >= day_start,
            Appointment.scheduled_at < day_end,
        )
        .group_by(Appointment.status)
    )

    counts = {row.status: row.count for row in rows}
    # Eventos de Google Calendar (agenda real de la clínica) que no son citas de SmileOS
    gcal_count = await db.scalar(
        select(func.count(CalendarEvent.id)).where(
            CalendarEvent.clinic_id == clinic_id,
            CalendarEvent.start_at >= day_start,
            CalendarEvent.start_at < day_end,
        )
    ) or 0
    counts["scheduled"] = counts.get("scheduled", 0) + gcal_count
    total = sum(counts.values())
    return {
        "total": total,
        "scheduled": counts.get("scheduled", 0),
        "confirmed": counts.get("confirmed", 0),
        "in_progress": counts.get("in_progress", 0),
        "completed": counts.get("completed", 0),
        "no_show": counts.get("no_show", 0),
        "cancelled": counts.get("cancelled", 0),
    }


async def get_weekly_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Citas completadas y nuevos pacientes en los últimos 7 días."""
    week_start = datetime.now(timezone.utc) - timedelta(days=7)

    completed = await db.scalar(
        select(func.count(Appointment.id)).where(
            Appointment.clinic_id == clinic_id,
            Appointment.status == "completed",
            Appointment.completed_at >= week_start,
        )
    ) or 0

    new_patients = await db.scalar(
        select(func.count(Patient.id)).where(
            Patient.clinic_id == clinic_id,
            Patient.created_at >= week_start,
        )
    ) or 0

    return {
        "completed_appointments": completed,
        "new_patients": new_patients,
    }


async def get_patient_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Total de pacientes activos y nuevos del mes en curso."""
    month_start = _month_start_utc()

    total_active = await db.scalar(
        select(func.count(Patient.id)).where(
            Patient.clinic_id == clinic_id,
            Patient.is_active == True,  # noqa: E712
        )
    ) or 0

    new_this_month = await db.scalar(
        select(func.count(Patient.id)).where(
            Patient.clinic_id == clinic_id,
            Patient.created_at >= month_start,
        )
    ) or 0

    return {
        "total_active": total_active,
        "new_this_month": new_this_month,
    }


async def get_monthly_patient_transactions(
    db: AsyncSession, clinic_id: uuid.UUID
) -> list[dict]:
    """Transacciones de ingreso del mes actual vinculadas a un paciente."""
    now_local = datetime.now(CLINIC_TZ)
    current_year = now_local.year
    current_month = now_local.month

    result = await db.execute(
        select(FinanceTransaction)
        .where(
            FinanceTransaction.clinic_id == clinic_id,
            FinanceTransaction.type == "ingreso",
            FinanceTransaction.patient_id.isnot(None),
            extract("year", FinanceTransaction.transaction_date) == current_year,
            extract("month", FinanceTransaction.transaction_date) == current_month,
        )
        .options(
            selectinload(FinanceTransaction.patient),
            selectinload(FinanceTransaction.doctor),
            selectinload(FinanceTransaction.procedure),
            selectinload(FinanceTransaction.cost_treatment),
        )
        .order_by(FinanceTransaction.transaction_date.desc(), FinanceTransaction.created_at.desc())
    )
    txs = list(result.scalars().all())

    rows = []
    for tx in txs:
        patient = tx.patient
        doctor = tx.doctor
        procedure_name = tx.procedure_display_name
        rows.append({
            "transaction_id": str(tx.id),
            "date": tx.transaction_date.isoformat()[:10],
            "patient_id": str(patient.id) if patient else None,
            "patient_name": patient.full_name if patient else tx.description,
            "procedure_name": procedure_name,
            "doctor_name": doctor.full_name if doctor else None,
            "amount": float(tx.amount_cordobas),
            "description": tx.description,
        })
    return rows


async def get_monthly_appointment_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Ingresos del mes actual y pacientes únicos atendidos según finanzas."""
    now_local = datetime.now(ZoneInfo("America/Managua"))
    current_year = now_local.year
    current_month = now_local.month

    base_filters = [
        FinanceTransaction.clinic_id == clinic_id,
        FinanceTransaction.type == "ingreso",
        extract("year", FinanceTransaction.transaction_date) == current_year,
        extract("month", FinanceTransaction.transaction_date) == current_month,
    ]

    patient_filter = FinanceTransaction.patient_id.isnot(None)

    total_citas = await db.scalar(
        select(func.count(FinanceTransaction.id)).where(*base_filters, patient_filter)
    ) or 0

    pacientes_unicos = await db.scalar(
        select(func.count(func.distinct(FinanceTransaction.patient_id))).where(
            *base_filters, patient_filter,
        )
    ) or 0

    return {
        "total_citas_mes": total_citas,
        "pacientes_unicos_mes": pacientes_unicos,
    }


def _today_local_date():
    return datetime.now(CLINIC_TZ).date()


def _first_last_visits_subq(clinic_id: uuid.UUID):
    """Por paciente: fecha de su primera y última visita (hasta hoy).

    Una "visita" es una cita no cancelada / no-show, o un ingreso registrado en
    Finanzas vinculado al paciente. Así el dashboard funciona tanto si la clínica
    usa la agenda como si solo registra los cobros en Finanzas.
    """
    today = _today_local_date()

    appt_visits = select(
        Appointment.patient_id.label("pid"),
        cast(func.timezone("America/Managua", Appointment.scheduled_at), Date).label("d"),
    ).where(
        Appointment.clinic_id == clinic_id,
        Appointment.patient_id.isnot(None),
        Appointment.status.not_in(["cancelled", "no_show"]),
    )

    fin_visits = select(
        FinanceTransaction.patient_id.label("pid"),
        FinanceTransaction.transaction_date.label("d"),
    ).where(
        FinanceTransaction.clinic_id == clinic_id,
        FinanceTransaction.type == "ingreso",
        FinanceTransaction.patient_id.isnot(None),
    )

    visits = appt_visits.union_all(fin_visits).subquery("visits")
    return (
        select(
            visits.c.pid.label("pid"),
            func.min(visits.c.d).label("first_d"),
            func.max(visits.c.d).label("last_d"),
        )
        .where(visits.c.d <= today)
        .group_by(visits.c.pid)
        .subquery("patient_visits")
    )


async def get_new_patients_by_month(
    db: AsyncSession, clinic_id: uuid.UUID, months: int = 12
) -> list[dict]:
    """Nuevos pacientes (primera visita) agrupados por mes, últimos N meses."""
    now_local = datetime.now(CLINIC_TZ)

    m, y = now_local.month, now_local.year
    for _ in range(months - 1):
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    window_start = now_local.date().replace(year=y, month=m, day=1)

    pv = _first_last_visits_subq(clinic_id)
    rows = (
        await db.execute(
            select(Patient.id, _patient_full_name(), Patient.phone, pv.c.first_d)
            .join(pv, Patient.id == pv.c.pid)
            .where(Patient.clinic_id == clinic_id, pv.c.first_d >= window_start)
            .order_by(pv.c.first_d)
        )
    ).all()

    by_month: dict[tuple[int, int], list] = {}
    for row in rows:
        by_month.setdefault((row.first_d.year, row.first_d.month), []).append({
            "patient_id": str(row.id),
            "patient_name": row.full_name,
            "phone": row.phone,
            "first_appointment_date": row.first_d.isoformat(),
            "appointment_type": None,
        })

    result = []
    cy, cm = now_local.year, now_local.month
    for _ in range(months):
        patients_in_month = by_month.get((cy, cm), [])
        result.append({
            "year": cy,
            "month": cm,
            "count": len(patients_in_month),
            "patients": patients_in_month,
        })
        cm -= 1
        if cm == 0:
            cm = 12
            cy -= 1
    return result


async def get_new_patients_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Pacientes cuya primera visita (cita o cobro) fue este mes."""
    month_start = _today_local_date().replace(day=1)
    pv = _first_last_visits_subq(clinic_id)

    new_count = await db.scalar(
        select(func.count()).select_from(pv).where(pv.c.first_d >= month_start)
    ) or 0

    return {"pacientes_nuevos_mes": new_count}


async def get_new_patients_list(db: AsyncSession, clinic_id: uuid.UUID) -> list[dict]:
    """Lista de pacientes con primera visita este mes para el modal del dashboard."""
    month_start = _today_local_date().replace(day=1)
    pv = _first_last_visits_subq(clinic_id)

    rows = (
        await db.execute(
            select(Patient.id, _patient_full_name(), Patient.phone, pv.c.first_d)
            .join(pv, Patient.id == pv.c.pid)
            .where(Patient.clinic_id == clinic_id, pv.c.first_d >= month_start)
            .order_by(pv.c.first_d)
        )
    ).all()

    return [
        {
            "patient_id": str(r.id),
            "patient_name": r.full_name,
            "phone": r.phone,
            "first_appointment_date": r.first_d.isoformat(),
            "appointment_type": None,
            "status": None,
        }
        for r in rows
    ]


async def get_returning_patients_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Pacientes que regresaron este mes: tuvieron visita este mes y además
    ya habían venido en un mes anterior."""
    month_start = _today_local_date().replace(day=1)
    pv = _first_last_visits_subq(clinic_id)

    returning = await db.scalar(
        select(func.count()).select_from(pv).where(
            pv.c.first_d < month_start,
            pv.c.last_d >= month_start,
        )
    ) or 0

    return {"pacientes_regresaron_mes": returning}


async def get_multi_visit_count(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    detail = await get_month_patient_visits(db, clinic_id)
    return {"pacientes_varias_veces_mes": len(detail["varias_veces"])}


async def get_month_patient_visits(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Detalle de pacientes del mes en curso: nuevos, que regresaron y que
    vinieron varias veces (en días distintos). Visita = cita no cancelada/no-show
    o ingreso registrado en Finanzas."""
    today = _today_local_date()
    month_start = today.replace(day=1)

    appt_visits = select(
        Appointment.patient_id.label("pid"),
        cast(func.timezone("America/Managua", Appointment.scheduled_at), Date).label("d"),
    ).where(
        Appointment.clinic_id == clinic_id,
        Appointment.patient_id.isnot(None),
        Appointment.status.not_in(["cancelled", "no_show"]),
    )
    fin_visits = select(
        FinanceTransaction.patient_id.label("pid"),
        FinanceTransaction.transaction_date.label("d"),
    ).where(
        FinanceTransaction.clinic_id == clinic_id,
        FinanceTransaction.type == "ingreso",
        FinanceTransaction.patient_id.isnot(None),
    )
    visits = appt_visits.union(fin_visits).subquery("visits")  # UNION = días distintos

    month_pids = select(visits.c.pid).where(
        visits.c.d >= month_start, visits.c.d <= today
    )
    rows = (
        await db.execute(
            select(visits.c.pid, visits.c.d, _patient_full_name(), Patient.phone)
            .join(Patient, Patient.id == visits.c.pid)
            .where(visits.c.pid.in_(month_pids), visits.c.d <= today)
            .order_by(visits.c.d)
        )
    ).all()

    patients: dict = {}
    for r in rows:
        info = patients.setdefault(r.pid, {
            "patient_id": str(r.pid),
            "patient_name": r.full_name,
            "phone": r.phone,
            "month_dates": [],
            "previous_dates": [],
        })
        (info["month_dates"] if r.d >= month_start else info["previous_dates"]).append(r.d)

    nuevos, regresaron, varias = [], [], []
    for info in patients.values():
        month_dates = info["month_dates"]
        prev = info["previous_dates"]
        base = {
            "patient_id": info["patient_id"],
            "patient_name": info["patient_name"],
            "phone": info["phone"],
            "visits_this_month": len(month_dates),
            "visit_dates": [d.isoformat() for d in month_dates],
        }
        if prev:
            regresaron.append({
                **base,
                "last_previous_visit": prev[-1].isoformat(),
                "previous_visits": len(prev),
            })
        else:
            nuevos.append({**base, "first_visit": month_dates[0].isoformat()})
        if len(month_dates) >= 2:
            varias.append(base)

    nuevos.sort(key=lambda x: x["first_visit"], reverse=True)
    regresaron.sort(key=lambda x: x["visit_dates"][-1], reverse=True)
    varias.sort(key=lambda x: (-x["visits_this_month"], x["patient_name"]))
    return {"nuevos": nuevos, "regresaron": regresaron, "varias_veces": varias}


async def get_treatment_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Planes de tratamiento agrupados por estado."""
    rows = await db.execute(
        select(
            TreatmentPlan.status,
            func.count(TreatmentPlan.id).label("count"),
        )
        .where(TreatmentPlan.clinic_id == clinic_id, TreatmentPlan.deleted_at.is_(None))
        .group_by(TreatmentPlan.status)
    )

    counts = {row.status: row.count for row in rows}
    return {
        "active": counts.get("active", 0),
        "on_hold": counts.get("on_hold", 0),
        "completed": counts.get("completed", 0),
        "abandoned": counts.get("abandoned", 0),
    }


async def get_rewards_stats(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    """Distribución de pacientes por nivel de Smile Rewards."""
    rows = await db.execute(
        select(
            RewardsAccount.level,
            func.count(RewardsAccount.id).label("count"),
        )
        .where(RewardsAccount.clinic_id == clinic_id)
        .group_by(RewardsAccount.level)
    )

    counts = {row.level: row.count for row in rows}
    total_pts = await db.scalar(
        select(func.coalesce(func.sum(RewardsAccount.total_points), 0)).where(
            RewardsAccount.clinic_id == clinic_id
        )
    ) or 0

    return {
        "by_level": {
            "starter": counts.get("starter", 0),
            "bronze": counts.get("bronze", 0),
            "silver": counts.get("silver", 0),
            "gold": counts.get("gold", 0),
            "diamond": counts.get("diamond", 0),
        },
        "total_points_in_circulation": total_pts,
    }


async def get_todays_schedule(
    db: AsyncSession, clinic_id: uuid.UUID
) -> list[dict]:
    """Agenda del día ordenada por hora — incluye paciente y dentista."""
    day_start, day_end = _today_range_utc()
    logger.info("Dashboard schedule: clinic=%s rango=[%s, %s)", clinic_id, day_start, day_end)

    result = await db.execute(
        select(Appointment)
        .where(
            Appointment.clinic_id == clinic_id,
            Appointment.scheduled_at >= day_start,
            Appointment.scheduled_at < day_end,
            Appointment.status.not_in(["cancelled"]),
        )
        .options(
            selectinload(Appointment.patient),
            selectinload(Appointment.dentist),
        )
        .order_by(Appointment.scheduled_at)
    )
    appointments = list(result.scalars().all())
    logger.info("Dashboard schedule: encontradas %d citas", len(appointments))

    schedule = []
    for appt in appointments:
        try:
            local_time = appt.scheduled_at.astimezone(CLINIC_TZ)
            patient = appt.patient
            dentist = appt.dentist
            schedule.append({
                "id": str(appt.id),
                "scheduled_at": appt.scheduled_at.isoformat(),
                "scheduled_at_local": local_time.strftime("%H:%M"),
                "duration_minutes": appt.duration_minutes,
                "appointment_type": appt.appointment_type,
                "status": appt.status,
                "patient": {
                    "id": str(patient.id) if patient else None,
                    "full_name": patient.full_name if patient else (appt.guest_name or "Paciente sin registro"),
                    "phone": patient.phone if patient else None,
                },
                "dentist": {
                    "id": str(dentist.id) if dentist else None,
                    "full_name": dentist.full_name if dentist else "Sin asignar",
                },
                "reason": appt.reason,
            })
        except Exception as exc:
            logger.error("Error serializando cita %s en dashboard: %s", appt.id, exc)

    # Eventos de Google Calendar de hoy (la agenda se arma desde ahí)
    ev_result = await db.execute(
        select(CalendarEvent)
        .where(
            CalendarEvent.clinic_id == clinic_id,
            CalendarEvent.start_at >= day_start,
            CalendarEvent.start_at < day_end,
        )
        .options(selectinload(CalendarEvent.patient))
        .order_by(CalendarEvent.start_at)
    )
    for ev in ev_result.scalars().all():
        try:
            local_time = ev.start_at.astimezone(CLINIC_TZ)
            duration = max(int((ev.end_at - ev.start_at).total_seconds() // 60), 0)
            patient = ev.patient
            schedule.append({
                "id": f"gcal-{ev.id}",
                "scheduled_at": ev.start_at.isoformat(),
                "scheduled_at_local": local_time.strftime("%H:%M"),
                "duration_minutes": duration,
                "appointment_type": None,
                "status": "scheduled",
                "patient": {
                    "id": str(patient.id) if patient else None,
                    "full_name": patient.full_name if patient else ev.title,
                    "phone": patient.phone if patient else None,
                },
                "dentist": {"id": None, "full_name": "Sin asignar"},
                "reason": None if patient is None else ev.title,
            })
        except Exception as exc:
            logger.error("Error serializando evento %s en dashboard: %s", ev.id, exc)

    schedule.sort(key=lambda i: i["scheduled_at"])
    return schedule


async def get_low_stock_products(db: AsyncSession, clinic_id: uuid.UUID) -> list[dict]:
    """Productos con stock agotado (≤ 0) o por debajo del mínimo configurado."""
    result = await db.execute(
        select(CostProduct).where(
            CostProduct.clinic_id == clinic_id,
            CostProduct.stock_qty.isnot(None),
            or_(
                CostProduct.stock_qty <= 0,
                and_(
                    CostProduct.min_stock_qty.isnot(None),
                    CostProduct.stock_qty <= CostProduct.min_stock_qty,
                ),
            ),
        ).order_by(CostProduct.stock_qty)
    )
    products = list(result.scalars().all())

    rows = []
    for p in products:
        status = "sin_stock" if p.stock_qty <= 0 else "bajo"
        rows.append({
            "id": str(p.id),
            "name": p.name,
            "category": p.category,
            "stock_qty": p.stock_qty,
            "min_stock_qty": p.min_stock_qty,
            "unit": p.presentation_unit,
            "status": status,
        })
    return rows
