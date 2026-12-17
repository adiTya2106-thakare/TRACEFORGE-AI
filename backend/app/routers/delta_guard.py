"""Authenticated Delta Exchange API Key diagnostics, Trade History sync, Pre-Trade Guard & Delta Value endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.security import enforce_rate_limit
from app.services.delta_auth import fetch_delta_authenticated_snapshot
from app.services.signal_guard import compute_delta_value_metrics, evaluate_signal_guard

router = APIRouter(tags=["Delta API Key & Signal Guard"])


class DeltaAccountProbeRequest(BaseModel):
    api_key: Optional[str] = Field(default=None, description="Optional read-only Delta API key (in-memory only; never stored)")
    api_secret: Optional[str] = Field(default=None, description="Optional read-only Delta API secret (in-memory only; never stored)")
    environment: str = Field(default="india_prod", pattern="^(india_prod|india_testnet)$")
    sync_traces: bool = Field(default=False)


class SignalGuardEvaluateRequest(BaseModel):
    symbol: str = Field(default="BTCUSD", pattern="^(BTCUSD|ETHUSD|SOLUSD)$")
    side: str = Field(default="BUY", pattern="^(BUY|SELL)$")
    order_size: float = Field(default=2.0, gt=0.0, le=50000.0)
    slippage_tolerance_bps: float = Field(default=15.0, ge=1.0, le=500.0)
    duplicate_window_sec: int = Field(default=30, ge=5, le=300)
    webhook_attempt: int = Field(default=1, ge=1, le=5)
    strategy_name: str = Field(default="TV_Delta_Guard", min_length=2, max_length=80)
    bot_id: str = Field(default="bot_delta_guard_01", min_length=2, max_length=64)
    use_live_delta_book: bool = Field(default=True)


@router.get("/api/delta/account/summary")
def get_delta_account_summary(
    environment: str = "india_prod",
    db: Session = Depends(get_db),
):
    return fetch_delta_authenticated_snapshot(db, environment=environment, sync_traces=False)


@router.post(
    "/api/delta/account/test",
    dependencies=[Depends(enforce_rate_limit("delta_auth_test", multiplier=2))],
)
def test_delta_account_connection(
    req: DeltaAccountProbeRequest,
    db: Session = Depends(get_db),
):
    return fetch_delta_authenticated_snapshot(
        db,
        api_key=req.api_key,
        api_secret=req.api_secret,
        environment=req.environment,
        sync_traces=req.sync_traces,
    )


@router.post(
    "/api/guard/evaluate",
    dependencies=[Depends(enforce_rate_limit("signal_guard", multiplier=1))],
)
def evaluate_pre_trade_guard(
    req: SignalGuardEvaluateRequest,
    db: Session = Depends(get_db),
):
    return evaluate_signal_guard(
        db,
        symbol=req.symbol,
        side=req.side,
        order_size=req.order_size,
        slippage_tolerance_bps=req.slippage_tolerance_bps,
        duplicate_window_sec=req.duplicate_window_sec,
        webhook_attempt=req.webhook_attempt,
        strategy_name=req.strategy_name,
        bot_id=req.bot_id,
        use_live_delta_book=req.use_live_delta_book,
    )


@router.get("/api/dashboard/delta-value")
def get_delta_value_case(db: Session = Depends(get_db)):
    return compute_delta_value_metrics(db)
