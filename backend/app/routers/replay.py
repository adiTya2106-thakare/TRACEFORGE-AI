"""Deterministic replay endpoint."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import ReplayOut
from app.services.replay import get_or_create_replay

router = APIRouter(prefix="/api/replay", tags=["Replay Laboratory"])


@router.get("/{trace_id}", response_model=ReplayOut)
def get_replay_session(trace_id: str, db: Session = Depends(get_db)):
    replay = get_or_create_replay(db, trace_id)
    if replay is None:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found for replay.")
    return replay
