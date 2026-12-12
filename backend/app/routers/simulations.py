"""Interactive Custom Scenario Lab endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import CustomSimulationRequest, CustomSimulationResponseOut
from app.security import enforce_rate_limit
from app.services.simulator import run_custom_simulation

router = APIRouter(prefix="/api/simulations", tags=["Scenario Lab"])


@router.post(
    "/run",
    response_model=CustomSimulationResponseOut,
    dependencies=[Depends(enforce_rate_limit("simulations", multiplier=2))],
)
def run_simulation(req: CustomSimulationRequest, db: Session = Depends(get_db)):
    return run_custom_simulation(db, req)
