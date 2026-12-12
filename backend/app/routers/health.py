"""Health, AI engine status, live Delta market status, and safety posture endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import (
    APP_NAME,
    APP_TAGLINE,
    APP_VERSION,
    DATABASE_DIALECT,
    SAFETY_POLICY,
    get_gemini_config,
    is_gemini_configured,
    is_public_demo_mode,
)
from app.database import get_db
from app.models import Trace
from app.services.delta_market import delta_stream
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["Health & System"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
        trace_count = db.query(Trace).count()
    except Exception:
        db_ok = False
        trace_count = 0

    gemini_ok = is_gemini_configured()
    _, gemini_model = get_gemini_config()
    delta_ws = delta_stream.status_summary()

    return {
        "status": "ok" if db_ok else "degraded",
        "app_name": APP_NAME,
        "version": APP_VERSION,
        "tagline": APP_TAGLINE,
        "database_connected": db_ok,
        "database_dialect": DATABASE_DIALECT,
        "environment": "production" if is_public_demo_mode() else "local",
        "public_demo_mode": is_public_demo_mode(),
        "stored_traces": trace_count,
        "demo_mode": True,
        "gemini_configured": gemini_ok,
        "gemini_model": gemini_model,
        "ai_status": "gemini_ready" if gemini_ok else "deterministic_fallback",
        "websocket_clients": ws_manager.client_count,
        "websocket_endpoint": "/ws/events",
        "delta_ws_state": delta_ws["connection_state"],
        "delta_ws_connected": delta_ws["is_connected"],
        "safety_policy": SAFETY_POLICY.model_dump(),
    }
