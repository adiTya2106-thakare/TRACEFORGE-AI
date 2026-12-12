"""Recurring pattern intelligence endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import PatternIntelligenceOut
from app.services.patterns import compute_pattern_intelligence

router = APIRouter(prefix="/api/patterns", tags=["Pattern Intelligence"])


@router.get("", response_model=PatternIntelligenceOut)
def get_pattern_intelligence(db: Session = Depends(get_db)):
    return compute_pattern_intelligence(db)
