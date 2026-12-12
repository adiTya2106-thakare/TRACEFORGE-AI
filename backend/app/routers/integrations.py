"""Integrations management & connectivity testing endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.security import enforce_rate_limit
from app.services.integrations_service import get_all_integrations_status, run_integration_test

router = APIRouter(prefix="/api/integrations", tags=["Integrations Centre"])


@router.get("/status")
def integrations_status(db: Session = Depends(get_db)):
    return get_all_integrations_status(db)


@router.post(
    "/{integration_id}/test",
    dependencies=[Depends(enforce_rate_limit("integration_test", multiplier=2))],
)
async def test_integration(integration_id: str, db: Session = Depends(get_db)):
    return await run_integration_test(db, integration_id)
