from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import require_permission
from app.services import onboarding_service

router = APIRouter(prefix="/onboarding", tags=["Onboarding"])


@router.get("")
async def get_onboarding(
    user: Annotated[object, require_permission("view_dashboard")],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Estado de la guía de primeros pasos de la clínica (calculado con datos reales)."""
    return {"success": True, "data": await onboarding_service.get_onboarding_status(db, user.clinic_id)}
