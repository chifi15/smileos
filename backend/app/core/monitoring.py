"""Monitoreo de errores con Sentry (opcional: sin SENTRY_DSN no hace nada).

Es una app con datos médicos: no se envían cuerpos de peticiones, cookies, cabeceras ni valores
de consultas SQL. Solo el tipo de error, el lugar del código y la ruta que falló.
"""
import os
import re

from app.core.config import get_settings

_SQL_PARAMS = re.compile(r"\[(parameters|SQL):.*", re.DOTALL)


def _scrub_text(text: str) -> str:
    return _SQL_PARAMS.sub("[consulta omitida]", text)[:500]


def _before_send(event, hint):
    req = event.get("request") or {}
    for key in ("data", "cookies", "headers", "query_string"):
        req.pop(key, None)
    event["request"] = req
    event.pop("user", None)
    for exc in (event.get("exception") or {}).get("values", []) or []:
        if isinstance(exc.get("value"), str):
            exc["value"] = _scrub_text(exc["value"])
    if isinstance(event.get("message"), str):
        event["message"] = _scrub_text(event["message"])
    return event


def _before_breadcrumb(crumb, hint):
    if crumb.get("category") in ("query", "httplib") or crumb.get("type") == "query":
        return None
    return crumb


def init_monitoring() -> bool:
    settings = get_settings()
    dsn = getattr(settings, "sentry_dsn", "")
    if not dsn:
        return False
    import sentry_sdk

    sentry_sdk.init(
        dsn=dsn,
        environment=settings.environment,
        release=os.getenv("RENDER_GIT_COMMIT"),
        send_default_pii=False,
        traces_sample_rate=0.0,
        before_send=_before_send,
        before_breadcrumb=_before_breadcrumb,
    )
    return True


def capture_exception(exc: BaseException) -> None:
    try:
        import sentry_sdk
        sentry_sdk.capture_exception(exc)
    except Exception:
        pass
