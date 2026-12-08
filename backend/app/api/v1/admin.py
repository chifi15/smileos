"""
Panel de administración de plataforma — SmileOS.
Protegido por el header X-Admin-Secret (no requiere cuenta de usuario).
"""
import uuid
from calendar import monthrange
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, Optional, Any

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.models.clinic import Clinic, ClinicSettings, ClinicPayment
from app.api.v1.settings import ALL_FEATURES, BASE_FEATURES, PLAN_FEATURES
from app.models.user import User
from app.models.patient import Patient
from app.models.costos import CostProduct, CostTreatment, CostAppointment, FixedCostsConfig
from app.services import costos_service

settings = get_settings()

router = APIRouter(prefix="/admin", tags=["Admin"])


# ─── Auth ─────────────────────────────────────────────────────────────────────

def _require_admin(x_admin_secret: str = Header(default="")) -> None:
    if not settings.admin_secret or x_admin_secret != settings.admin_secret:
        raise HTTPException(status_code=403, detail="Admin access required.")


AdminAuth = Depends(_require_admin)


# ─── Schemas ──────────────────────────────────────────────────────────────────

class PlanUpdate(BaseModel):
    plan: str
    plan_expires_at: Optional[datetime] = None


class FeaturesUpdate(BaseModel):
    features: list[str]


class AdminProductIn(BaseModel):
    name: str
    category: str = "otros"
    unit_price: float = 0.0
    presentation: str = ""
    portion_description: str = ""
    supplier: Optional[str] = None
    notes: Optional[str] = None
    total_cost: Optional[float] = None
    presentation_qty: Optional[float] = None
    presentation_unit: Optional[str] = None
    portion_qty: Optional[float] = None
    stock_qty: Optional[float] = None
    min_stock_qty: Optional[float] = None


class AdminProductBulkIn(BaseModel):
    products: list[AdminProductIn]


class AdminAppointmentIn(BaseModel):
    number: int
    name: str
    materials: list[Any] = []


class AdminTreatmentIn(BaseModel):
    name: str
    description: Optional[str] = None
    professional_fee_per_hour: float = 192.0
    total_hours: float = 1.0
    fixed_costs: float = 216.0
    clinic_margin_pct: float = 0.15
    suggested_price: Optional[float] = None
    appointments: list[AdminAppointmentIn] = []


class AdminFixedCostItemIn(BaseModel):
    id: str
    name: str
    amount: float


class AdminFixedCostsIn(BaseModel):
    patients_per_month: int = 40
    fee_per_hour: float = 192.0
    items: list[AdminFixedCostItemIn] = []


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/sentry-test", dependencies=[AdminAuth])
async def sentry_test():
    """Provoca un error a propósito para comprobar que el monitoreo (Sentry) recibe avisos."""
    raise RuntimeError("Prueba de Sentry: error provocado a propósito desde /admin/sentry-test")


@router.get("/clinics")
async def list_clinics(
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Lista todas las clínicas registradas con métricas básicas."""
    clinics_result = await db.execute(
        select(Clinic).options(selectinload(Clinic.settings)).order_by(Clinic.created_at.desc())
    )
    clinics = list(clinics_result.scalars().all())

    # Patient count per clinic
    pt_rows = await db.execute(
        select(Patient.clinic_id, func.count(Patient.id).label("cnt"))
        .where(Patient.is_active == True)
        .group_by(Patient.clinic_id)
    )
    patient_counts = {str(r.clinic_id): r.cnt for r in pt_rows}

    # Última conexión por clínica: el último login/renovación de sesión de cualquiera de sus usuarios
    seen_rows = await db.execute(
        select(User.clinic_id, func.max(User.last_login_at).label("last_seen"))
        .group_by(User.clinic_id)
    )
    last_seen = {str(r.clinic_id): r.last_seen for r in seen_rows}

    # User + owner per clinic
    user_rows = await db.execute(
        select(User.clinic_id, User.email, User.role, func.count(User.id).over(partition_by=User.clinic_id).label("total"))
        .where(User.is_active == True)
    )
    user_data: dict[str, dict] = {}
    for row in user_rows:
        cid = str(row.clinic_id)
        if cid not in user_data:
            user_data[cid] = {"count": row.total, "owner_email": None}
        if row.role == "clinic_owner" and not user_data[cid]["owner_email"]:
            user_data[cid]["owner_email"] = row.email

    rows = []
    for c in clinics:
        cid = str(c.id)
        ud = user_data.get(cid, {})
        rows.append({
            "id": cid,
            "name": c.name,
            "slug": c.slug,
            "plan": c.plan,
            "plan_expires_at": c.plan_expires_at.isoformat() if c.plan_expires_at else None,
            "is_active": c.is_active,
            "patient_count": patient_counts.get(cid, 0),
            "user_count": ud.get("count", 0),
            "owner_email": ud.get("owner_email"),
            "display_name": c.settings.display_name if c.settings else c.name,
            "created_at": c.created_at.isoformat(),
            "last_seen_at": last_seen[cid].isoformat() if last_seen.get(cid) else None,
        })
    return {"success": True, "data": rows}


@router.get("/clinics/{clinic_id}")
async def get_clinic(
    clinic_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Detalle completo de una clínica para el panel de admin."""
    clinic = await db.scalar(select(Clinic).where(Clinic.id == clinic_id))
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")

    products_result = await db.execute(
        select(CostProduct).where(CostProduct.clinic_id == clinic_id).order_by(CostProduct.category, CostProduct.name)
    )
    products = [
        {
            "id": str(p.id),
            "name": p.name,
            "category": p.category,
            "unit_price": p.unit_price,
            "presentation": p.presentation,
            "presentation_unit": p.presentation_unit,
            "stock_qty": p.stock_qty,
            "min_stock_qty": p.min_stock_qty,
        }
        for p in products_result.scalars().all()
    ]

    treatments_result = await db.execute(
        select(CostTreatment).where(CostTreatment.clinic_id == clinic_id).order_by(CostTreatment.name)
    )
    treatments = [
        {
            "id": str(t.id),
            "name": t.name,
            "professional_fee_per_hour": t.professional_fee_per_hour,
            "total_hours": t.total_hours,
            "suggested_price": t.suggested_price,
        }
        for t in treatments_result.scalars().all()
    ]

    fixed_costs = await costos_service.get_fixed_costs(db, clinic_id)
    await db.commit()

    return {
        "success": True,
        "data": {
            "products": products,
            "treatments": treatments,
            "fixed_costs": {
                "patients_per_month": fixed_costs.patients_per_month,
                "fee_per_hour": fixed_costs.fee_per_hour,
                "items": fixed_costs.items or [],
            },
        },
    }


@router.get("/clinics/{clinic_id}/activity")
async def get_clinic_activity(
    clinic_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 60,
):
    """Últimos cambios registrados en la clínica (misma fuente que la pestaña Actividad)."""
    from app.models.audit import AuditLog

    limit = max(1, min(limit, 200))
    rows = await db.execute(
        select(AuditLog, User.full_name)
        .outerjoin(User, User.id == AuditLog.user_id)
        .where(AuditLog.clinic_id == clinic_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    )
    return {
        "success": True,
        "data": [
            {
                "id": str(a.id),
                "action": a.action,
                "resource_type": a.resource_type,
                "description": a.description,
                "user_name": name,
                "created_at": a.created_at.isoformat(),
            }
            for a, name in rows.all()
        ],
    }


@router.patch("/clinics/{clinic_id}/plan")
async def update_plan(
    clinic_id: uuid.UUID,
    body: PlanUpdate,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Cambia el plan de una clínica y actualiza los features según el plan."""
    clinic = await db.scalar(select(Clinic).where(Clinic.id == clinic_id))
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    clinic.plan = body.plan
    clinic.plan_expires_at = body.plan_expires_at
    # Auto-aplicar features del plan (el admin puede sobreescribir luego)
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id))
    if cs is not None:
        from sqlalchemy.orm.attributes import flag_modified
        cs.features = PLAN_FEATURES.get(body.plan, [])
        flag_modified(cs, "features")
    await db.commit()
    return {
        "success": True,
        "data": {
            "plan": clinic.plan,
            "plan_expires_at": clinic.plan_expires_at,
            "features_applied": PLAN_FEATURES.get(body.plan, []),
        },
    }


class PaymentCreate(BaseModel):
    plan: str
    months: int
    amount_usd: Decimal
    method: Optional[str] = None
    note: Optional[str] = None


def _add_months(dt: datetime, months: int) -> datetime:
    m = dt.month - 1 + months
    year, month = dt.year + m // 12, m % 12 + 1
    return dt.replace(year=year, month=month, day=min(dt.day, monthrange(year, month)[1]))


def _payment_row(p: ClinicPayment) -> dict:
    return {
        "id": str(p.id),
        "plan": p.plan,
        "months": p.months,
        "amount_usd": float(p.amount_usd),
        "method": p.method,
        "note": p.note,
        "period_start": p.period_start.isoformat(),
        "period_end": p.period_end.isoformat(),
        "created_at": p.created_at.isoformat(),
    }


@router.post("/clinics/{clinic_id}/payments", status_code=201)
async def register_payment(
    clinic_id: uuid.UUID,
    body: PaymentCreate,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Registra un pago y extiende la suscripción: suma los meses desde el vencimiento
    actual (si sigue vigente y es el mismo plan) o desde hoy."""
    from app.api.v1.settings import PLAN_FEATURES as _PF
    from sqlalchemy.orm.attributes import flag_modified

    if body.plan not in ("pro", "clinic"):
        raise HTTPException(status_code=400, detail="El plan debe ser pro o clinic.")
    if body.months < 1 or body.months > 36:
        raise HTTPException(status_code=400, detail="Los meses deben estar entre 1 y 36.")
    if body.amount_usd < 0:
        raise HTTPException(status_code=400, detail="El monto no puede ser negativo.")
    clinic = await db.scalar(select(Clinic).where(Clinic.id == clinic_id))
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")

    now = datetime.now(timezone.utc)
    start = now
    if clinic.plan == body.plan and clinic.plan_expires_at and clinic.plan_expires_at > now:
        start = clinic.plan_expires_at
    end = _add_months(start, body.months)

    clinic.plan = body.plan
    clinic.plan_expires_at = end
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id))
    if cs is not None:
        cs.features = _PF.get(body.plan, [])
        flag_modified(cs, "features")
    payment = ClinicPayment(
        clinic_id=clinic_id,
        plan=body.plan,
        months=body.months,
        amount_usd=body.amount_usd,
        method=(body.method or None),
        note=(body.note or None),
        period_start=start,
        period_end=end,
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)
    return {"success": True, "data": {"payment": _payment_row(payment), "plan": clinic.plan, "plan_expires_at": end.isoformat()}}


@router.get("/clinics/{clinic_id}/payments")
async def list_payments(
    clinic_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    rows = (await db.execute(
        select(ClinicPayment).where(ClinicPayment.clinic_id == clinic_id).order_by(ClinicPayment.created_at.desc())
    )).scalars().all()
    return {"success": True, "data": [_payment_row(r) for r in rows]}


@router.post("/clinics/{clinic_id}/products", status_code=201)
async def add_product(
    clinic_id: uuid.UUID,
    body: AdminProductIn,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Agrega un producto al inventario de la clínica."""
    data = body.model_dump()
    obj = await costos_service.create_product(db, clinic_id, data)
    await db.commit()
    return {"success": True, "data": {"id": str(obj.id), "name": obj.name}}


@router.post("/clinics/{clinic_id}/products/bulk", status_code=201)
async def add_products_bulk(
    clinic_id: uuid.UUID,
    body: AdminProductBulkIn,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Agrega varios productos a la vez al inventario de la clínica."""
    created = []
    for product_data in body.products:
        obj = await costos_service.create_product(db, clinic_id, product_data.model_dump())
        created.append({"id": str(obj.id), "name": obj.name})
    await db.commit()
    return {"success": True, "data": created}


@router.delete("/clinics/{clinic_id}/products/{product_id}", status_code=204)
async def delete_product(
    clinic_id: uuid.UUID,
    product_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Elimina un producto del inventario de la clínica."""
    product = await db.scalar(
        select(CostProduct).where(CostProduct.id == product_id, CostProduct.clinic_id == clinic_id)
    )
    if not product:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    await db.delete(product)
    await db.commit()


@router.post("/clinics/{clinic_id}/treatments", status_code=201)
async def add_treatment(
    clinic_id: uuid.UUID,
    body: AdminTreatmentIn,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Agrega un tratamiento de costos a la clínica."""
    data = body.model_dump(exclude={"appointments"})
    apts = [a.model_dump() for a in body.appointments]
    obj = await costos_service.create_treatment(db, clinic_id, data, apts)
    await db.commit()
    return {"success": True, "data": {"id": str(obj.id), "name": obj.name}}


@router.delete("/clinics/{clinic_id}/treatments/{treatment_id}", status_code=204)
async def delete_treatment(
    clinic_id: uuid.UUID,
    treatment_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Elimina un tratamiento de costos de la clínica."""
    treatment = await db.scalar(
        select(CostTreatment).where(CostTreatment.id == treatment_id, CostTreatment.clinic_id == clinic_id)
    )
    if not treatment:
        raise HTTPException(status_code=404, detail="Tratamiento no encontrado.")
    await db.delete(treatment)
    await db.commit()


@router.post("/clinics/{clinic_id}/copy-from/{source_clinic_id}", status_code=200)
async def copy_setup_from_clinic(
    clinic_id: uuid.UUID,
    source_clinic_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Copia todos los productos y tratamientos de costos de una clínica origen a la clínica destino."""
    if clinic_id == source_clinic_id:
        raise HTTPException(status_code=400, detail="La clínica origen y destino no pueden ser la misma.")

    # Verificar que ambas clínicas existen
    for cid, label in [(clinic_id, "destino"), (source_clinic_id, "origen")]:
        exists = await db.scalar(select(Clinic.id).where(Clinic.id == cid))
        if not exists:
            raise HTTPException(status_code=404, detail=f"Clínica {label} no encontrada.")

    # Cargar productos de origen
    products_result = await db.execute(
        select(CostProduct)
        .where(CostProduct.clinic_id == source_clinic_id)
        .order_by(CostProduct.sort_order)
    )
    source_products = list(products_result.scalars().all())

    # Cargar tratamientos con citas de origen
    treatments_result = await db.execute(
        select(CostTreatment)
        .where(CostTreatment.clinic_id == source_clinic_id)
        .options(selectinload(CostTreatment.appointments))
        .order_by(CostTreatment.sort_order)
    )
    source_treatments = list(treatments_result.scalars().all())

    # Copiar productos
    products_copied = 0
    for p in source_products:
        data = {
            "name": p.name, "category": p.category, "unit_price": p.unit_price,
            "presentation": p.presentation, "portion_description": p.portion_description,
            "supplier": p.supplier, "notes": p.notes, "total_cost": p.total_cost,
            "presentation_qty": p.presentation_qty, "presentation_unit": p.presentation_unit,
            "portion_qty": p.portion_qty, "stock_qty": p.stock_qty,
            "min_stock_qty": p.min_stock_qty, "purchase_date": p.purchase_date,
        }
        await costos_service.create_product(db, clinic_id, data)
        products_copied += 1

    # Copiar tratamientos con sus citas
    treatments_copied = 0
    for t in source_treatments:
        data = {
            "name": t.name, "description": t.description,
            "professional_fee_per_hour": t.professional_fee_per_hour,
            "total_hours": t.total_hours, "fixed_costs": t.fixed_costs,
            "clinic_margin_pct": t.clinic_margin_pct, "suggested_price": t.suggested_price,
            "procedure_catalog_id": t.procedure_catalog_id,
        }
        appointments = [
            {"number": a.number, "name": a.name, "materials": a.materials}
            for a in t.appointments
        ]
        await costos_service.create_treatment(db, clinic_id, data, appointments)
        treatments_copied += 1

    await db.commit()
    return {
        "success": True,
        "data": {"products_copied": products_copied, "treatments_copied": treatments_copied},
    }


@router.put("/clinics/{clinic_id}/fixed-costs")
async def set_fixed_costs(
    clinic_id: uuid.UUID,
    body: AdminFixedCostsIn,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Establece costos fijos y honorarios de la clínica."""
    items_dicts = [i.model_dump() for i in body.items]
    await costos_service.update_fixed_costs(db, clinic_id, body.patients_per_month, items_dicts)
    await costos_service.update_honorarios(db, clinic_id, body.fee_per_hour)
    await db.commit()
    return {"success": True, "data": {"patients_per_month": body.patients_per_month, "fee_per_hour": body.fee_per_hour}}


@router.post("/features/apply-to-all")
async def apply_features_to_all_clinics(
    body: FeaturesUpdate,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Aplica el mismo conjunto de features a TODAS las clínicas."""
    valid = [f for f in body.features if f in ALL_FEATURES]
    all_settings = (await db.scalars(select(ClinicSettings))).all()
    from sqlalchemy.orm.attributes import flag_modified
    for cs in all_settings:
        cs.features = valid
        flag_modified(cs, "features")
    await db.commit()
    return {"success": True, "data": {"updated": len(all_settings), "features": valid}}


@router.get("/clinics/{clinic_id}/features")
async def get_clinic_features(
    clinic_id: uuid.UUID,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Devuelve los features habilitados para la clínica y la lista de todos los disponibles."""
    clinic = await db.scalar(select(Clinic).where(Clinic.id == clinic_id))
    if not clinic:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id))
    if not cs:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    plan = clinic.plan or "free"
    plan_defaults = PLAN_FEATURES.get(plan, [])
    stored = cs.features or []
    # resolved = lo que el usuario realmente ve
    from app.api.v1.settings import BASE_FEATURES as _BASE
    resolved = list(dict.fromkeys(_BASE + plan_defaults + stored))
    return {
        "success": True,
        "data": {
            "enabled": resolved,
            "stored": stored,
            "plan": plan,
            "plan_features": plan_defaults,
            "all": ALL_FEATURES,
            "base": BASE_FEATURES,
        },
    }


@router.patch("/clinics/{clinic_id}/features")
async def update_clinic_features(
    clinic_id: uuid.UUID,
    body: FeaturesUpdate,
    _: Annotated[None, AdminAuth],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Actualiza los features habilitados para la clínica."""
    cs = await db.scalar(select(ClinicSettings).where(ClinicSettings.clinic_id == clinic_id))
    if not cs:
        raise HTTPException(status_code=404, detail="Clínica no encontrada.")
    valid = [f for f in body.features if f in ALL_FEATURES]
    cs.features = valid
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(cs, "features")
    await db.commit()
    return {"success": True, "data": {"enabled": valid}}
