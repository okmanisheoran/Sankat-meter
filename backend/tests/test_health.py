from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.db import _database_path
from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    """Check a no-input request returns HTTP 200 and the expected ok payload."""
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_database_path_uses_vercel_temporary_storage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Choose writable temporary SQLite storage on Vercel deployments."""
    monkeypatch.delenv("DATABASE_PATH", raising=False)
    monkeypatch.setenv("VERCEL", "1")

    assert _database_path() == Path("/tmp/sankat_meter.db")


def test_database_path_respects_explicit_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Prefer an explicitly configured SQLite path over deployment defaults."""
    monkeypatch.setenv("DATABASE_PATH", "custom/risk_meter.db")
    monkeypatch.setenv("VERCEL", "1")

    assert _database_path() == Path("custom/risk_meter.db")
