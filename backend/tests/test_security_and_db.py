"""Tests for PostgreSQL URL normalization, cross-DB migrations, admin protection, and rate/quota guards."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.config import normalize_database_url
from app.database import init_db
from app.security import SlidingWindowRateLimiter, gemini_quota_guard
from app.services.gemini_ai import synthesize_with_gemini


def test_database_url_normalization_and_cross_db_init(tmp_path):
    assert normalize_database_url("postgres://u:p@host:5432/db") == "postgresql+psycopg2://u:p@host:5432/db"
    assert normalize_database_url("postgresql://u:p@host:5432/db") == "postgresql+psycopg2://u:p@host:5432/db"
    assert normalize_database_url("").startswith("sqlite:///")

    sqlite_file = tmp_path / "migration_check.db"
    eng = create_engine(f"sqlite:///{sqlite_file.as_posix()}", connect_args={"check_same_thread": False})
    init_db(target_engine=eng)
    # Re-running init_db must be cleanly idempotent using SQLAlchemy inspect()
    init_db(target_engine=eng)


def test_public_demo_mode_protects_admin_routes_and_allows_token(client: TestClient, monkeypatch):
    monkeypatch.setenv("PUBLIC_DEMO_MODE", "true")
    monkeypatch.setenv("ADMIN_API_TOKEN", "test_secret_admin_99")

    # Health exposes safe posture without leaking token or keys
    h = client.get("/api/health").json()
    assert h["public_demo_mode"] is True
    assert h["environment"] == "production"
    assert h["database_dialect"] in {"sqlite", "postgresql"}
    assert "test_secret_admin_99" not in str(h)

    # Unauthenticated destructive reset, force reload, and settings write blocked with 403
    assert client.delete("/api/demo/reset").status_code == 403
    assert client.post("/api/demo/load?force_reload=true").status_code == 403
    assert client.put("/api/settings", json={"idempotency_window_sec": 45}).status_code == 403

    # Safe read & standard idempotent load still allowed for public judges
    assert client.get("/api/traces").status_code == 200
    assert client.post("/api/demo/load?force_reload=false").status_code == 200

    # Valid X-Admin-Token unlocks settings mutation & reset
    headers = {"X-Admin-Token": "test_secret_admin_99"}
    r_set = client.put("/api/settings", json={"idempotency_window_sec": 45}, headers=headers)
    assert r_set.status_code == 200
    assert r_set.json()["idempotency_window_sec"] == 45


def test_rate_limiter_and_gemini_quota_guard(monkeypatch):
    limiter = SlidingWindowRateLimiter()
    monkeypatch.delenv("TRACEFORGE_DISABLE_RATE_LIMIT", raising=False)
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)

    limiter.check("sim:1.2.3.4", 2)
    limiter.check("sim:1.2.3.4", 2)
    try:
        limiter.check("sim:1.2.3.4", 2)
        assert False, "Expected HTTP 429 on 3rd request within minute"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 429

    # GeminiQuotaGuard enforces minute limit without calling external Gemini API
    monkeypatch.setenv("GEMINI_API_KEY", "dummy_key_for_guard_test")
    monkeypatch.setenv("GEMINI_RPM_LIMIT", "1")
    monkeypatch.setenv("GEMINI_DAILY_BUDGET", "50")
    gemini_quota_guard._minute_calls.clear()

    allowed1, _ = gemini_quota_guard.allow_call()
    assert allowed1 is True
    text, mode, status = synthesize_with_gemini({"trace_id": "trc_guard"}, client_factory=lambda _k: None)
    assert text is None
    assert mode == "DETERMINISTIC_FALLBACK"
    assert status == "fallback_minute_rpm_guard"
