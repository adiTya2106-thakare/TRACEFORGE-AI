"""Demo data load (idempotent by default) and reset endpoints."""

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.security import enforce_rate_limit, require_admin_access
from app.services.demo_loader import load_demo_data, reset_demo_data

router = APIRouter(prefix="/api/demo", tags=["Demo Scenarios"])


@router.post("/load", dependencies=[Depends(enforce_rate_limit("demo_load", multiplier=2))])
def load_demo(
    request: Request,
    force_reload: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    if force_reload:
        require_admin_access(request)
    return load_demo_data(db, force_reload=force_reload)


@router.delete("/reset", dependencies=[Depends(require_admin_access)])
def reset_demo(db: Session = Depends(get_db)):
    counts = reset_demo_data(db)
    return {"reset": True, "deleted": counts}
