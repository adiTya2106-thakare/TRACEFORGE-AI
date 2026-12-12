"""Health and safety posture endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import APP_NAME, APP_TAGLINE, APP_VERSION, SAFETY_POLICY
from app.database import get_db
from app.models import Trace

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

    return {
        "status": "ok" if db_ok else "degraded",
        "app_name": APP_NAME,
        "version": APP_VERSION,
        "tagline": APP_TAGLINE,
        "database_connected": db_ok,
        "stored_traces": trace_count,
        "demo_mode": True,
        "safety_policy": SAFETY_POLICY.model_dump(),
    }
