import uuid
import io
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.dependencies import require_permission
from app.core import storage
from app.core.exceptions import NotFoundError, ValidationError
from app.models.finance import FinanceTransaction
from app.models.user import User
from app.services import finance_service, audit_service

router = APIRouter(prefix="/finances", tags=["Finanzas"])

_ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
_MIME_TO_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf"}
_MAX_BYTES = 10 * 1024 * 1024  # 10 MB


_DIFF_FIELDS = [
    ("amount_cordobas", "Monto", lambda v: f"C$ {v:,.2f}"),
    ("description", "Descripción", None),
    ("category", "Categoría", None),
    ("transaction_date", "Fecha", lambda v: str(v)[:10]),
    ("patient", "Paciente", lambda v: v["full_name"]),
    ("procedure", "Procedimiento", lambda v: v["name"]),
    ("doctor", "Doctor", lambda v: v["full_name"]),
    ("procedure_quantity", "Cantidad", None),
    ("fee_multiplier", "Multiplicador de honorarios y costos fijos", lambda v: f"×{v}"),
    ("invoice_number", "N° comprobante", None),
    ("notes", "Notas", None),
]


def _build_diff(before: dict, after: dict) -> list[dict]:
    """Lista legible de campos que cambiaron en una edición (antes → después)."""
    out = []
    for key, label, fmt in _DIFF_FIELDS:
        b, a = before.get(key), after.get(key)
        if b == a or (b in (None, "") and a in (None, "")):
            continue
        show = lambda v: "—" if v in (None, "") else (fmt(v) if fmt else str(v))
        out.append({"label": label, "before": show(b), "after": show(a)})
    return out


def _serialize(t) -> dict:
    return {
        "id": str(t.id),
        "type": t.type,
        "category": t.category,
        "description": t.description,
        "amount_cordobas": float(t.amount_cordobas),
        "original_amount": float(t.original_amount) if t.original_amount else None,
        "original_currency": t.original_currency,
        "exchange_rate_used": float(t.exchange_rate_used) if t.exchange_rate_used else None,
        "patient": {"id": str(t.patient.id), "full_name": t.patient.full_name} if t.patient else None,
        "procedure": (
            {"id": str(t.procedure.id), "name": t.procedure.name} if t.procedure
            else {"id": str(t.cost_treatment.id), "name": t.cost_treatment.name} if t.cost_treatment
            else None
        ),
        "cost_treatment_id": str(t.cost_treatment_id) if t.cost_treatment_id else None,
        "cost_treatment": {"id": str(t.cost_treatment.id), "name": t.cost_treatment.name} if t.cost_treatment else None,
        "procedure_quantity": t.procedure_quantity,
        "scale_fees_by_quantity": t.scale_fees_by_quantity,
        "fee_multiplier": t.fee_multiplier,
        "cost_appointment_id": t.cost_appointment_id,
        "deducted_materials": t.deducted_materials,
        "extra_procedures": t.extra_procedures,
        "operational_cost_snapshot": float(t.operational_cost_snapshot) if (t.operational_cost_snapshot and t.type == "ingreso") else None,
        "doctor": {"id": str(t.doctor.id), "full_name": t.doctor.full_name} if t.doctor else None,
        "invoice_number": t.invoice_number,
        "transaction_date": t.transaction_date.isoformat(),
        "notes": t.notes,
        "receipt_url": f"/api/v1/finances/{t.id}/receipt/file" if t.receipt_path else None,
        "created_by": {"id": str(t.created_by.id), "full_name": t.created_by.full_name} if t.created_by else None,
        "created_at": t.created_at.isoformat(),
    }


async def _get_tx(db: AsyncSession, clinic_id: uuid.UUID, tx_id: uuid.UUID) -> FinanceTransaction:
    tx = await db.scalar(
        select(FinanceTransaction).where(
            FinanceTransaction.id == tx_id,
            FinanceTransaction.clinic_id == clinic_id,
        )
    )
    if not tx:
        raise NotFoundError("Transacción")
    return tx


class TransactionCreate(BaseModel):
    type: str
    category: str
    description: str
    original_amount: float
    original_currency: str = "NIO"
    exchange_rate: float | None = None
    patient_id: str | None = None
    procedure_id: str | None = None
    cost_treatment_id: str | None = None
    cost_appointment_id: str | None = None
    quantity: int = 1
    sessions: int = 1
    scale_fees_by_quantity: bool = True
    fee_multiplier: float | None = None
    operational_cost_override: float | None = None
    doctor_id: str | None = None
    invoice_number: str | None = None
    transaction_date: date
    notes: str | None = None
    deducted_materials: list | None = None
    extra_procedures: list | None = None


class TransactionUpdate(BaseModel):
    category: str | None = None
    description: str | None = None
    original_amount: float | None = None
    original_currency: str | None = None
    exchange_rate: float | None = None
    patient_id: str | None = None
    procedure_id: str | None = None
    cost_treatment_id: str | None = None
    cost_appointment_id: str | None = None
    quantity: int | None = None
    sessions: int | None = None
    scale_fees_by_quantity: bool | None = None
    fee_multiplier: float | None = None
    operational_cost_override: float | None = None
    doctor_id: str | None = None
    invoice_number: str | None = None
    transaction_date: date | None = None
    notes: str | None = None
    deducted_materials: list | None = None
    extra_procedures: list | None = None


class ExchangeRateUpdate(BaseModel):
    rate: float


@router.get("/doctors")
async def list_doctors(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from sqlalchemy import select
    result = await db.execute(
        select(User)
        .where(
            User.clinic_id == user.clinic_id,
            User.is_active == True,
            User.role.in_(["clinic_owner", "admin", "dentist"]),
        )
        .order_by(User.full_name)
    )
    doctors = result.scalars().all()
    return {"success": True, "data": [{"id": str(d.id), "full_name": d.full_name, "role": d.role} for d in doctors]}


@router.get("/exchange-rate")
async def get_exchange_rate(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    rate = await finance_service.get_exchange_rate(db, user.clinic_id)
    return {"success": True, "data": {"rate": float(rate)}}


@router.patch("/exchange-rate")
async def update_exchange_rate(
    body: ExchangeRateUpdate,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    rate = await finance_service.set_exchange_rate(db, user.clinic_id, Decimal(str(body.rate)))
    return {"success": True, "data": {"rate": float(rate)}}


@router.get("/summary")
async def get_summary(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
):
    summary = await finance_service.get_summary(db, user.clinic_id, year, month)
    return {"success": True, "data": summary}


@router.get("/ganancia-breakdown")
async def get_ganancia_breakdown(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
):
    data = await finance_service.get_ganancia_breakdown(db, user.clinic_id, year, month)
    return {"success": True, "data": data}


@router.get("/by-patient")
async def income_by_patient(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int | None = Query(default=None),
    month: int | None = Query(default=None),
):
    data = await finance_service.get_income_by_patient(db, user.clinic_id, year, month)
    return {"success": True, "data": data}


@router.get("/patient/{patient_id_param}")
async def list_patient_transactions(
    patient_id_param: uuid.UUID,
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    txs = await finance_service.list_patient_transactions(db, user.clinic_id, patient_id_param)
    return {"success": True, "data": [_serialize(t) for t in txs]}


@router.get("/honorarios")
async def get_honorarios(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
):
    data = await finance_service.get_honorarios_by_procedure(db, user.clinic_id, year, month)
    return {"success": True, "data": data}


@router.get("")
async def list_transactions(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
    type: str | None = Query(default=None),
):
    txs = await finance_service.list_transactions(db, user.clinic_id, year, month, type)
    return {"success": True, "data": [_serialize(t) for t in txs]}


@router.post("", status_code=201)
async def create_transaction(
    body: TransactionCreate,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    tx = await finance_service.create_transaction(
        db, user.clinic_id, user.id, body.model_dump()
    )
    tipo = "ingreso" if tx.type == "ingreso" else "egreso"

    # Deducir inventario por materiales usados
    inventory_changes: list[str] = []
    if tx.deducted_materials:
        from app.services import costos_service
        from app.models.costos import CostProduct
        from sqlalchemy import select as sa_select
        procedure_qty = tx.procedure_quantity or 1
        aggregated: dict[str, float] = {}
        for m in tx.deducted_materials:
            pid = m.get("productId")
            qty = float(m.get("qty") or 0)
            if pid and qty > 0:
                aggregated[pid] = aggregated.get(pid, 0) + qty
        for product_id, used_portions in aggregated.items():
            product = await db.scalar(
                sa_select(CostProduct).where(
                    CostProduct.id == uuid.UUID(product_id),
                    CostProduct.clinic_id == user.clinic_id,
                )
            )
            if not product:
                continue
            deduct_qty = used_portions * (product.portion_qty or 1) * procedure_qty
            await costos_service.update_product_stock(db, user.clinic_id, uuid.UUID(product_id), -deduct_qty, "add")
            inventory_changes.append(f"{product.name}: {used_portions:.2f} porciones deducidas del inventario")

    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="finance.created", resource_type="finance", resource_id=str(tx.id),
        description=f"Registró {tipo}: {tx.description} (C${float(tx.amount_cordobas):,.2f})",
        patient_id=tx.patient_id,
        metadata={"snapshot": _serialize(tx), "inventory_changes": inventory_changes},
    )
    return {"success": True, "data": _serialize(tx)}


# ─── Receipt endpoints ─────────────────────────────────────────────────────────

@router.post("/{tx_id}/receipt")
async def upload_receipt(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    file: UploadFile = File(...),
):
    if file.content_type not in _ALLOWED_MIME:
        raise ValidationError("Formato no permitido. Use JPEG, PNG, WebP o PDF.")

    data = await file.read()
    if len(data) > _MAX_BYTES:
        raise ValidationError("El archivo excede el tamaño máximo de 10 MB.")

    tx = await _get_tx(db, user.clinic_id, tx_id)

    # Delete old receipt if exists
    if tx.receipt_path:
        storage.delete_file(tx.receipt_path)

    ext = _MIME_TO_EXT[file.content_type]
    path = f"receipts/{user.clinic_id}/{tx_id}.{ext}"
    storage.save_file(path, data)

    tx.receipt_path = path
    await db.commit()
    await db.refresh(tx)

    from app.services.finance_service import _LOAD
    from sqlalchemy.orm import selectinload
    from sqlalchemy import select as sa_select
    result = await db.execute(
        sa_select(FinanceTransaction).where(FinanceTransaction.id == tx_id).options(*_LOAD)
    )
    tx = result.scalar_one()
    return {"success": True, "data": _serialize(tx)}


@router.get("/{tx_id}/receipt/file")
async def get_receipt_file(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    tx = await _get_tx(db, user.clinic_id, tx_id)
    if not tx.receipt_path:
        raise NotFoundError("Comprobante")
    ext = tx.receipt_path.rsplit(".", 1)[-1].lower()
    mime = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "pdf": "application/pdf"}.get(ext, "application/octet-stream")
    try:
        data = storage.read_file(tx.receipt_path)
    except Exception:
        raise NotFoundError("Archivo de comprobante")
    return StreamingResponse(iter([data]), media_type=mime)


@router.delete("/{tx_id}/receipt")
async def delete_receipt(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    tx = await _get_tx(db, user.clinic_id, tx_id)
    if tx.receipt_path:
        storage.delete_file(tx.receipt_path)
        tx.receipt_path = None
        await db.commit()
    return {"success": True}


@router.patch("/{tx_id}")
async def update_transaction(
    tx_id: uuid.UUID,
    body: TransactionUpdate,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.services.finance_service import _LOAD
    from app.services import costos_service
    from sqlalchemy import select as sa_select

    # Snapshot de materiales ANTES de editar
    old_result = await db.execute(
        sa_select(FinanceTransaction)
        .where(FinanceTransaction.id == tx_id, FinanceTransaction.clinic_id == user.clinic_id)
        .options(*_LOAD)
    )
    old_tx = old_result.scalar_one_or_none()
    before_snapshot = _serialize(old_tx) if old_tx else None
    old_materials: dict[str, float] = {}
    if old_tx and old_tx.deducted_materials:
        for m in old_tx.deducted_materials:
            old_materials[m["productId"]] = old_materials.get(m["productId"], 0) + m["qty"]

    data = body.model_dump(exclude_unset=True)
    tx = await finance_service.update_transaction(db, user.clinic_id, tx_id, data)

    # Reconciliar inventario si cambiaron los materiales deducidos
    inventory_changes = []
    old_apt_id = old_tx.cost_appointment_id if old_tx else None
    new_apt_id = tx.cost_appointment_id
    apt_changed = old_apt_id != new_apt_id

    if "deducted_materials" in data:
        new_materials: dict[str, float] = {}
        if tx.deducted_materials:
            for m in tx.deducted_materials:
                new_materials[m["productId"]] = new_materials.get(m["productId"], 0) + m["qty"]

        # Si el frontend mandó materiales vacíos pero la cita cambió,
        # cargar los materiales de la nueva cita desde costos como fallback
        if not new_materials and apt_changed and new_apt_id:
            from app.models.costos import CostAppointment
            apt = await db.scalar(
                sa_select(CostAppointment).where(CostAppointment.id == new_apt_id)
            )
            if apt and apt.materials:
                for m in apt.materials:
                    pid = m.get("productId")
                    qty = float(m.get("quantity") or m.get("qty") or 0)
                    if pid and qty > 0:
                        new_materials[pid] = new_materials.get(pid, 0) + qty
                # Guardar en deducted_materials para que DELETE pueda restaurar
                if new_materials:
                    tx.deducted_materials = [
                        {"productId": pid, "qty": qty}
                        for pid, qty in new_materials.items()
                    ]

        all_product_ids = set(old_materials.keys()) | set(new_materials.keys())
        for product_id in all_product_ids:
            old_qty = old_materials.get(product_id, 0.0)
            new_qty = new_materials.get(product_id, 0.0)
            diff = new_qty - old_qty
            if abs(diff) < 0.0001:
                continue
            from app.models.costos import CostProduct
            product = await db.scalar(
                sa_select(CostProduct).where(CostProduct.id == uuid.UUID(product_id), CostProduct.clinic_id == user.clinic_id)
            )
            if not product:
                continue
            # diff > 0 → más material deducido → restar del stock
            # diff < 0 → menos material deducido → devolver al stock
            stock_delta = -diff * (product.portion_qty or 1)
            await costos_service.update_product_stock(db, user.clinic_id, uuid.UUID(product_id), stock_delta, "add")
            action = "devuelto al" if stock_delta > 0 else "deducido del"
            inventory_changes.append(f"{product.name}: {abs(diff):.2f} porciones {action} inventario")

    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="finance.updated", resource_type="finance", resource_id=str(tx.id),
        description=f"Editó transacción: {tx.description} (C${float(tx.amount_cordobas):,.2f})",
        patient_id=tx.patient_id,
        metadata={
            "snapshot": _serialize(tx),
            "inventory_changes": inventory_changes,
            "diff": _build_diff(before_snapshot, _serialize(tx)) if before_snapshot else [],
        },
    )
    return {"success": True, "data": _serialize(tx)}


@router.delete("/{tx_id}")
async def delete_transaction(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.services.finance_service import _LOAD
    from sqlalchemy import select as sa_select
    result = await db.execute(
        sa_select(FinanceTransaction)
        .where(FinanceTransaction.id == tx_id, FinanceTransaction.clinic_id == user.clinic_id)
        .options(*_LOAD)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise NotFoundError("Transacción")
    tx_snapshot = _serialize(tx)
    tx_desc = tx.description
    patient_id = tx.patient_id

    # Restaurar inventario antes de eliminar
    inventory_changes: list[str] = []
    if tx.deducted_materials:
        from app.services import costos_service
        from app.models.costos import CostProduct
        procedure_qty = tx.procedure_quantity or 1
        aggregated: dict[str, float] = {}
        for m in tx.deducted_materials:
            pid = m.get("productId")
            qty = float(m.get("qty") or 0)
            if pid and qty > 0:
                aggregated[pid] = aggregated.get(pid, 0) + qty
        for product_id, used_portions in aggregated.items():
            product = await db.scalar(
                sa_select(CostProduct).where(
                    CostProduct.id == uuid.UUID(product_id),
                    CostProduct.clinic_id == user.clinic_id,
                )
            )
            if not product:
                continue
            restore_qty = used_portions * (product.portion_qty or 1) * procedure_qty
            await costos_service.update_product_stock(db, user.clinic_id, uuid.UUID(product_id), restore_qty, "add")
            inventory_changes.append(f"{product.name}: {used_portions:.2f} porciones devueltas al inventario")

    await finance_service.delete_transaction(db, user.clinic_id, tx_id)
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="finance.deleted", resource_type="finance", resource_id=str(tx_id),
        description=f"Eliminó transacción: {tx_desc}",
        patient_id=patient_id,
        metadata={"snapshot": tx_snapshot, "inventory_changes": inventory_changes},
    )
    return {"success": True}


@router.get("/export/excel")
async def export_excel(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
):
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from openpyxl.utils import get_column_letter
    except ImportError:
        return {"error": "openpyxl not installed"}

    txs = await finance_service.list_transactions(db, user.clinic_id, year, month)
    summary = await finance_service.get_summary(db, user.clinic_id, year, month)

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f"Finanzas {year}-{str(month).zfill(2)}"

    MONTHS_ES = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                 "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]

    header_font = Font(bold=True, color="FFFFFF", size=11)
    summary_fill = PatternFill("solid", fgColor="1e3a5f")
    thin = Side(style="thin", color="e2e8f0")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    center = Alignment(horizontal="center", vertical="center")
    right_align = Alignment(horizontal="right", vertical="center")

    ws.merge_cells("A1:J1")
    ws["A1"] = f"Reporte Financiero — {MONTHS_ES[month]} {year}"
    ws["A1"].font = Font(bold=True, size=14, color="1e3a5f")
    ws["A1"].alignment = center
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:E2")
    ws["A2"] = "RESUMEN DEL MES"
    ws["A2"].font = Font(bold=True, color="FFFFFF")
    ws["A2"].fill = summary_fill
    ws["A2"].alignment = center

    summary_rows = [
        ("Ingresos Brutos", summary["ingresos_brutos"]),
        ("Total Egresos", summary["egresos"]),
        ("Costos Operativos (tratamientos)", summary["costos_operativos"]),
        ("Ingreso Neto (bruto - egresos)", summary["ingreso_neto"]),
        ("Ingreso Neto (incluyendo costos op.)", summary["ingreso_neto_con_op"]),
    ]
    for i, (label, val) in enumerate(summary_rows):
        row = 3 + i
        ws[f"A{row}"] = label
        ws[f"A{row}"].font = Font(bold=True)
        ws[f"B{row}"] = val
        ws[f"B{row}"].number_format = '"C$"#,##0.00'
        ws[f"B{row}"].alignment = right_align

    start_row = 9
    headers = ["Fecha", "Tipo", "Categoría", "Descripción", "Paciente",
               "Procedimiento", "Factura #", "Moneda", "Monto Original", "Monto C$", "Costo Op. C$", "Notas"]
    widths = [12, 10, 22, 30, 20, 22, 12, 8, 15, 15, 14, 25]

    for col, (h, w) in enumerate(zip(headers, widths), 1):
        cell = ws.cell(row=start_row, column=col, value=h)
        cell.font = header_font
        cell.fill = PatternFill("solid", fgColor="1e3a5f")
        cell.alignment = center
        cell.border = border
        ws.column_dimensions[get_column_letter(col)].width = w

    ALL_CAT = {
        "pago_tratamiento": "Pago tratamiento", "otro_ingreso": "Otro ingreso",
        "laboratorio": "Laboratorio", "insumos": "Insumos", "renta": "Renta",
        "servicios": "Servicios", "salario": "Salario", "otro_egreso": "Otro egreso",
    }

    for i, t in enumerate(txs):
        row = start_row + 1 + i
        row_fill = PatternFill("solid", fgColor="dcfce7") if t.type == "ingreso" else PatternFill("solid", fgColor="fee2e2")
        values = [
            t.transaction_date.strftime("%d/%m/%Y"),
            "Ingreso" if t.type == "ingreso" else "Egreso",
            ALL_CAT.get(t.category, t.category),
            t.description,
            t.patient.full_name if t.patient else "",
            (t.procedure_display_name or ""),
            t.invoice_number or "",
            t.original_currency or "NIO",
            float(t.original_amount) if t.original_amount else float(t.amount_cordobas),
            float(t.amount_cordobas),
            float(t.operational_cost_snapshot) if t.operational_cost_snapshot else "",
            t.notes or "",
        ]
        for col, val in enumerate(values, 1):
            cell = ws.cell(row=row, column=col, value=val)
            cell.border = border
            cell.fill = row_fill
            if col in (9, 10, 11):
                cell.number_format = '"C$"#,##0.00'
                cell.alignment = right_align

    total_row = start_row + 1 + len(txs)
    ws.cell(row=total_row, column=9, value="TOTALES").font = Font(bold=True)
    ws.cell(row=total_row, column=10, value=summary["ingresos_brutos"]).font = Font(bold=True, color="16a34a")
    ws.cell(row=total_row, column=10).number_format = '"C$"#,##0.00'

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    filename = f"finanzas_{year}_{str(month).zfill(2)}.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ─── Expense Categories ────────────────────────────────────────────────────────

class ExpenseCategoryOut(BaseModel):
    id: str
    key: str
    label: str
    sort_order: int
    covered_by_op_costs: bool = False
    is_doctor_payment: bool = False

    class Config:
        from_attributes = True


class ExpenseCategoryIn(BaseModel):
    label: str


class ExpenseCategoryPatch(BaseModel):
    label: str | None = None
    covered_by_op_costs: bool | None = None
    is_doctor_payment: bool | None = None


def _cat_out(c) -> dict:
    return {
        "id": str(c.id), "key": c.key, "label": c.label, "sort_order": c.sort_order,
        "covered_by_op_costs": bool(c.covered_by_op_costs),
        "is_doctor_payment": bool(c.is_doctor_payment),
    }


@router.get("/expense-categories", response_model=list[ExpenseCategoryOut])
async def get_expense_categories(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    cats = await finance_service.list_expense_categories(db, user.clinic_id)
    return [_cat_out(c) for c in cats]


@router.post("/expense-categories", response_model=ExpenseCategoryOut, status_code=201)
async def create_expense_category(
    body: ExpenseCategoryIn,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    cat = await finance_service.create_expense_category(db, user.clinic_id, body.label.strip())
    return _cat_out(cat)


@router.patch("/expense-categories/{cat_id}", response_model=ExpenseCategoryOut)
async def update_expense_category(
    cat_id: uuid.UUID,
    body: ExpenseCategoryPatch,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    cat = await finance_service.update_expense_category(
        db, user.clinic_id, cat_id,
        label=body.label.strip() if body.label else None,
        covered_by_op_costs=body.covered_by_op_costs,
        is_doctor_payment=body.is_doctor_payment,
    )
    if not cat:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    return _cat_out(cat)


@router.delete("/expense-categories/{cat_id}", status_code=204)
async def delete_expense_category(
    cat_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    ok = await finance_service.delete_expense_category(db, user.clinic_id, cat_id)
    if not ok:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Categoría no encontrada")


# ─── Must be last: wildcard single-segment route ───────────────────────────────

@router.get("/deleted")
async def list_deleted_transactions(
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int = Query(...),
    month: int = Query(...),
):
    from app.services.finance_service import _LOAD
    from sqlalchemy import extract
    result = await db.execute(
        select(FinanceTransaction)
        .where(
            FinanceTransaction.clinic_id == user.clinic_id,
            FinanceTransaction.deleted_at.is_not(None),
            extract("year", FinanceTransaction.transaction_date) == year,
            extract("month", FinanceTransaction.transaction_date) == month,
        )
        .options(*_LOAD)
        .order_by(FinanceTransaction.deleted_at.desc())
    )
    txs = result.scalars().all()
    return {"success": True, "data": [_serialize(t) for t in txs]}


@router.post("/{tx_id}/restore")
async def restore_transaction(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("manage_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.services.finance_service import _LOAD
    from sqlalchemy import select as sa_select
    result = await db.execute(
        sa_select(FinanceTransaction)
        .where(
            FinanceTransaction.id == tx_id,
            FinanceTransaction.clinic_id == user.clinic_id,
            FinanceTransaction.deleted_at.is_not(None),
        )
        .options(*_LOAD)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise NotFoundError("Transacción eliminada")

    # Re-deducir inventario (se devolvió al stock cuando se eliminó)
    if tx.deducted_materials:
        from app.services import costos_service
        from app.models.costos import CostProduct
        procedure_qty = tx.procedure_quantity or 1
        aggregated: dict[str, float] = {}
        for m in tx.deducted_materials:
            pid = m.get("productId")
            qty = float(m.get("qty") or 0)
            if pid and qty > 0:
                aggregated[pid] = aggregated.get(pid, 0) + qty
        for product_id, used_portions in aggregated.items():
            product = await db.scalar(
                sa_select(CostProduct).where(
                    CostProduct.id == uuid.UUID(product_id),
                    CostProduct.clinic_id == user.clinic_id,
                )
            )
            if product:
                deduct_qty = used_portions * (product.portion_qty or 1) * procedure_qty
                await costos_service.update_product_stock(
                    db, user.clinic_id, uuid.UUID(product_id), deduct_qty, "subtract"
                )

    tx.deleted_at = None
    await audit_service.log(
        db, clinic_id=user.clinic_id, user_id=user.id,
        action="finance.restored", resource_type="finance", resource_id=str(tx_id),
        description=f"Restauró transacción: {tx.description}",
        patient_id=tx.patient_id,
    )
    await db.commit()
    return {"success": True, "data": _serialize(tx)}


@router.get("/{tx_id}")
async def get_transaction(
    tx_id: uuid.UUID,
    user: Annotated[object, require_permission("view_patients")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    from app.services.finance_service import _LOAD
    from sqlalchemy import select as sa_select
    result = await db.execute(
        sa_select(FinanceTransaction)
        .where(FinanceTransaction.id == tx_id, FinanceTransaction.clinic_id == user.clinic_id)
        .options(*_LOAD)
    )
    tx = result.scalar_one_or_none()
    if not tx:
        raise NotFoundError("Transacción")
    return {"success": True, "data": _serialize(tx)}
