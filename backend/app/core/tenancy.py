"""Ayudas de aislamiento entre clínicas (multi-tenant).

Todo ID que llegue en el cuerpo de una petición (paciente, doctor, tratamiento…) debe
comprobarse contra la clínica del usuario antes de guardarse: de lo contrario una clínica
podría vincular registros de otra y, vía los JOIN de reportes y agendas, ver sus datos.
"""
import uuid
from typing import Iterable

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError


def _to_uuid(value) -> uuid.UUID | None:
    if value is None or value == "":
        return None
    try:
        return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        raise NotFoundError("Registro")


async def ensure_in_clinic(
    db: AsyncSession,
    model,
    ids: Iterable | uuid.UUID | str | None,
    clinic_id: uuid.UUID,
    label: str = "Registro",
) -> None:
    """Lanza 404 si algún id no existe en la clínica indicada. Ignora ids vacíos/None."""
    if ids is None or isinstance(ids, (str, uuid.UUID)):
        ids = [ids]
    wanted = {u for u in (_to_uuid(i) for i in ids) if u is not None}
    if not wanted:
        return
    found = await db.scalar(
        select(func.count(model.id)).where(model.id.in_(wanted), model.clinic_id == clinic_id)
    )
    if (found or 0) != len(wanted):
        raise NotFoundError(label)
