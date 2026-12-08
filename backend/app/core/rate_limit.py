import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from slowapi import Limiter

from app.core.config import get_settings
from app.core.exceptions import SmileOSException

settings = get_settings()


def client_ip(request: Request) -> str:
    """IP real del visitante. Detrás del proxy de Render, request.client es la IP del proxy:
    sin esto todos los usuarios compartirían el mismo límite."""
    h = request.headers
    for name in ("cf-connecting-ip", "true-client-ip"):
        v = h.get(name)
        if v:
            return v.strip()
    xff = h.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


limiter = Limiter(
    key_func=client_ip,
    storage_uri=settings.redis_url or None,  # sin Redis (REDIS_URL vacío) usa memoria
    default_limits=[],
)


class TooManyAttemptsError(SmileOSException):
    def __init__(self, message: str):
        super().__init__(status_code=429, code="RATE_LIMITED", message=message)


class FailureGuard:
    """Bloquea temporalmente tras muchos intentos fallidos, por clave (correo o IP).
    Vive en memoria del servidor: se reinicia si el servidor se reinicia (suficiente para frenar
    adivinación de contraseñas en una sola instancia)."""

    def __init__(self, max_failures: int, window_seconds: int):
        self.max = max_failures
        self.window = window_seconds
        self._fails: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._fails[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if not q:
            self._fails.pop(key, None)
            return deque()
        return q

    def retry_after(self, key: str) -> int:
        """Segundos que faltan para poder reintentar (0 si no está bloqueado)."""
        now = time.monotonic()
        with self._lock:
            q = self._prune(key, now)
            if len(q) >= self.max:
                return max(1, int(self.window - (now - q[0])))
            return 0

    def fail(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            self._prune(key, now)
            self._fails[key].append(now)
            if len(self._fails) > 50_000:  # tope de memoria
                for k in list(self._fails)[:10_000]:
                    self._fails.pop(k, None)

    def reset(self, key: str) -> None:
        with self._lock:
            self._fails.pop(key, None)


# 8 fallos por correo y 20 por IP en 15 minutos
login_email_guard = FailureGuard(max_failures=8, window_seconds=15 * 60)
login_ip_guard = FailureGuard(max_failures=20, window_seconds=15 * 60)
password_guard = FailureGuard(max_failures=6, window_seconds=15 * 60)


def raise_if_locked(*pairs: tuple[FailureGuard, str]) -> None:
    wait = max((g.retry_after(k) for g, k in pairs), default=0)
    if wait:
        mins = (wait + 59) // 60
        raise TooManyAttemptsError(
            f"Demasiados intentos fallidos. Espera {mins} minuto{'s' if mins != 1 else ''} e inténtalo de nuevo."
        )
