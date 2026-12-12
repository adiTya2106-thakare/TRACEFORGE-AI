"""Demo data load (idempotent by default) and reset endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.demo_loader import load_demo_data, reset_demo_data

router = APIRouter(prefix="/api/demo", tags=["Demo Scenarios"])


@router.post("/load")
def load_demo(
    force_reload: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    return load_demo_data(db, force_reload=force_reload)


@router.delete("/reset")
def reset_demo(db: Session = Depends(get_db)):
    counts = reset_demo_data(db)
    return {"reset": True, "deleted": counts}
