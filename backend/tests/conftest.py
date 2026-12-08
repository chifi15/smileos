"""Infraestructura de pruebas.

Las pruebas de API usan SIEMPRE una base de datos temporal local (TEST_DATABASE_URL),
nunca la de producción: si la dirección no es local, se aborta.
"""
import os
import subprocess
import sys
import uuid
from pathlib import Path
from urllib.parse import urlparse

import pytest

TEST_DB_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://postgres@localhost:5544/smileos_test"
)
_host = urlparse(TEST_DB_URL.replace("+asyncpg", "")).hostname or ""
if _host not in {"localhost", "127.0.0.1", "::1", "postgres"}:
    raise RuntimeError(f"TEST_DATABASE_URL apunta a un servidor no local ({_host}). Abortado por seguridad.")

# Debe fijarse ANTES de importar la app (la configuración se lee al importar).
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ.setdefault("SECRET_KEY", "test-secret-key-not-for-production")
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:3000")
os.environ.pop("SENTRY_DSN", None)
os.environ.pop("REDIS_URL", None)

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _admin_url() -> str:
    return TEST_DB_URL.replace("+asyncpg", "+psycopg2")


@pytest.fixture(scope="session")
def _schema():
    """Deja la base de pruebas vacía y aplica todas las migraciones."""
    import sqlalchemy as sa

    eng = sa.create_engine(_admin_url(), isolation_level="AUTOCOMMIT")
    with eng.connect() as c:
        c.execute(sa.text("DROP SCHEMA IF EXISTS public CASCADE"))
        c.execute(sa.text("CREATE SCHEMA public"))
        for ext in ("pgcrypto", "unaccent", "pg_trgm"):
            c.execute(sa.text(f"CREATE EXTENSION IF NOT EXISTS {ext}"))
    eng.dispose()
    res = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "heads"],
        cwd=BACKEND_DIR, env=os.environ.copy(), capture_output=True, text=True,
    )
    assert res.returncode == 0, f"Fallaron las migraciones:\n{res.stdout}\n{res.stderr}"


@pytest.fixture(scope="session")
def client(_schema):
    """Un solo cliente para toda la sesión (comparte el bucle de eventos con la base)."""
    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.rate_limit import limiter

    limiter.enabled = False  # los límites de intentos tienen sus propias pruebas
    with TestClient(app) as c:
        yield c


class Clinic:
    """Clínica registrada con su usuario administrador y su sesión."""

    def __init__(self, client, name: str):
        self.client = client
        self.email = f"{uuid.uuid4().hex[:10]}@example.com"
        self.password = "Clave1234"
        r = client.post("/api/v1/auth/register", json={
            "clinic_name": name, "full_name": f"Dr. {name}", "email": self.email,
            "password": self.password, "confirm_password": self.password,
        })
        assert r.status_code == 201, r.text
        data = r.json()["data"]
        self.token = data["access_token"]
        self.user_id = data["user"]["id"]
        self.clinic_id = data["user"]["clinic_id"]

    @property
    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.token}"}

    def post(self, path, **kw):
        return self.client.post(f"/api/v1{path}", headers=self.headers, **kw)

    def get(self, path, **kw):
        return self.client.get(f"/api/v1{path}", headers=self.headers, **kw)

    def patch(self, path, **kw):
        return self.client.patch(f"/api/v1{path}", headers=self.headers, **kw)


@pytest.fixture(scope="session")
def make_clinic(client):
    return lambda name="Clinica": Clinic(client, f"{name} {uuid.uuid4().hex[:6]}")


@pytest.fixture()
def clinic(make_clinic):
    return make_clinic("Principal")
