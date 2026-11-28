from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import require_permission
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
async def get_dashboard(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """
    KPIs principales del dashboard.
    Ejecuta todas las consultas en la misma sesión de base de datos.
    """
    today = await dashboard_service.get_today_stats(db, user.clinic_id)
    weekly = await dashboard_service.get_weekly_stats(db, user.clinic_id)
    patients = await dashboard_service.get_patient_stats(db, user.clinic_id)
    treatments = await dashboard_service.get_treatment_stats(db, user.clinic_id)
    rewards = await dashboard_service.get_rewards_stats(db, user.clinic_id)
    monthly = await dashboard_service.get_monthly_appointment_stats(db, user.clinic_id)
    returning = await dashboard_service.get_returning_patients_stats(db, user.clinic_id)
    new_patients = await dashboard_service.get_new_patients_stats(db, user.clinic_id)
    multi = await dashboard_service.get_multi_visit_count(db, user.clinic_id)

    return {
        "success": True,
        "data": {
            "today": today,
            "last_7_days": weekly,
            "patients": patients,
            "treatment_plans": treatments,
            "smile_rewards": rewards,
            "monthly": {**monthly, **returning, **new_patients, **multi},
        },
    }


@router.get("/new-patients")
async def get_new_patients(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Pacientes con primera visita este mes."""
    rows = await dashboard_service.get_new_patients_list(db, user.clinic_id)
    return {"success": True, "data": rows}


@router.get("/month-patients")
async def get_month_patients(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Pacientes del mes: nuevos, que regresaron y que vinieron varias veces."""
    data = await dashboard_service.get_month_patient_visits(db, user.clinic_id)
    return {"success": True, "data": data}


@router.get("/new-patients-history")
async def get_new_patients_history(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Nuevos pacientes agrupados por mes (últimos 12 meses)."""
    rows = await dashboard_service.get_new_patients_by_month(db, user.clinic_id)
    return {"success": True, "data": rows}


@router.get("/monthly-patients")
async def get_monthly_patients(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Detalle de pacientes atendidos en el mes actual (según finanzas)."""
    rows = await dashboard_service.get_monthly_patient_transactions(db, user.clinic_id)
    return {"success": True, "data": rows}


@router.get("/schedule")
async def get_todays_schedule(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Agenda del día de hoy (sin citas canceladas), ordenada por hora."""
    # Sincroniza Google Calendar si toca (misma lógica de cooldown que la agenda)
    try:
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from app.services import calendar_service
        d = datetime.now(ZoneInfo("America/Managua")).date().isoformat()
        await calendar_service.get_events(db, user.clinic_id, d, d, auto_sync=True)
    except Exception:
        pass
    schedule = await dashboard_service.get_todays_schedule(db, user.clinic_id)
    return {"success": True, "data": schedule}


@router.get("/low-stock")
async def get_low_stock(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Productos con stock agotado o por debajo del mínimo configurado."""
    items = await dashboard_service.get_low_stock_products(db, user.clinic_id)
    return {"success": True, "data": items}
