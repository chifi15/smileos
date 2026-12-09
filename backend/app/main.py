from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy import text
from slowapi.errors import RateLimitExceeded

from app.core.config import get_settings
from app.core.redis import get_redis, close_redis
from app.core.exceptions import SmileOSException
from app.core.database import engine
from app.core.rate_limit import limiter

settings = get_settings()

from app.core.monitoring import init_monitoring, capture_exception  # noqa: E402
init_monitoring()


async def _assign_missing_patient_numbers() -> None:
    async with engine.begin() as conn:
        await conn.execute(text("""
            UPDATE patients
            SET patient_number = sub.new_num
            FROM (
                SELECT id,
                       ROW_NUMBER() OVER (PARTITION BY clinic_id ORDER BY created_at)
                           AS new_num
                FROM patients
                WHERE patient_number IS NULL
            ) sub
            WHERE patients.id = sub.id
        """))


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await get_redis()
    except Exception:
        pass  # Redis is optional; app runs without it
    try:
        await _assign_missing_patient_numbers()
    except Exception:
        pass  # No bloquear el arranque si falla el backfill
    yield
    await close_redis()


app = FastAPI(
    title="SmileOS API",
    description="Sistema operativo para clínicas dentales — LATAM",
    version="0.1.0",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
    lifespan=lifespan,
)
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _cors_headers(request: Request) -> dict:
    """Incluye CORS en respuestas de error (Starlette no los agrega automáticamente)."""
    origin = request.headers.get("origin")
    if not origin:
        return {}
    allowed = settings.cors_origins
    if origin in allowed or "*" in allowed:
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    return {}


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={
            "success": False,
            "error": {"code": "RATE_LIMITED", "message": "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo."},
        },
        headers={"Retry-After": "60", **_cors_headers(request)},
    )


@app.exception_handler(SmileOSException)
async def smileos_exception_handler(request: Request, exc: SmileOSException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": exc.detail},
        headers=_cors_headers(request),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    first_error = exc.errors()[0] if exc.errors() else {}
    message = first_error.get("msg", "Error de validación.").replace("Value error, ", "")
    return JSONResponse(
        status_code=422,
        content={
            "success": False,
            "error": {"code": "VALIDATION_ERROR", "message": message},
        },
        headers=_cors_headers(request),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    import logging
    logging.getLogger("smileos").error("Unhandled exception: %s", exc, exc_info=True)
    capture_exception(exc)
    # En producción no se muestra el detalle del error al visitante (puede revelar datos internos)
    detail = "Ocurrió un error inesperado. Ya fue registrado; intenta de nuevo en un momento."
    if not settings.is_production:
        detail = f"Error interno: {exc}"
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {"code": "INTERNAL_ERROR", "message": detail},
        },
        headers=_cors_headers(request),
    )


@app.get("/health", tags=["Sistema"])
async def health_check():
    return {"success": True, "data": {"status": "ok", "version": "0.1.0"}}


# Routers
from app.api.v1 import auth, patients, appointments, catalog, treatments, dashboard, photos, odontogram, finances, audit, costos, export, reports, calendar, whatsapp, billing, admin, booking, support  # noqa: E402
from app.api.v1.odontogram import quote_router  # noqa: E402
from app.api.v1.settings import settings_router, users_router  # noqa: E402
from app.api.v1.rewards import router as rewards_router, levels_router  # noqa: E402
app.include_router(auth.router, prefix="/api/v1")
app.include_router(billing.router, prefix="/api/v1")
app.include_router(patients.router, prefix="/api/v1")
app.include_router(appointments.router, prefix="/api/v1")
app.include_router(rewards_router, prefix="/api/v1")
app.include_router(levels_router, prefix="/api/v1")
app.include_router(catalog.router, prefix="/api/v1")
app.include_router(treatments.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(photos.router, prefix="/api/v1")
app.include_router(odontogram.router, prefix="/api/v1")
app.include_router(quote_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")
app.include_router(users_router, prefix="/api/v1")
app.include_router(finances.router, prefix="/api/v1")
app.include_router(audit.router, prefix="/api/v1")
app.include_router(costos.router, prefix="/api/v1")
app.include_router(export.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(calendar.router, prefix="/api/v1")
app.include_router(whatsapp.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(booking.router, prefix="/api/v1")
app.include_router(support.router, prefix="/api/v1")
app.include_router(support.admin_router, prefix="/api/v1")
