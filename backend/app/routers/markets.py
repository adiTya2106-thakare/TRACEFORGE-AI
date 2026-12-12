"""Live Delta Exchange India market intelligence endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.delta_market import (
    delta_stream,
    fetch_live_candles,
    fetch_live_market_snapshot,
    fetch_live_products,
    test_delta_rest_connection,
    test_delta_ws_connection,
)

router = APIRouter(prefix="/api/markets", tags=["Live Delta Market Intelligence"])


@router.get("/products")
def get_live_products():
    return fetch_live_products()


@router.get("/snapshot")
def get_market_snapshot(
    symbol: str = Query(default="BTCUSD"),
    persist: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    return fetch_live_market_snapshot(db, symbol=symbol, persist=persist)


@router.get("/candles")
def get_market_candles(
    symbol: str = Query(default="BTCUSD"),
    resolution: str = Query(default="5m"),
    hours: int = Query(default=4, ge=1, le=72),
):
    return fetch_live_candles(symbol=symbol, resolution=resolution, hours=hours)


@router.get("/stream-status")
def get_stream_status():
    return {
        "ws_status": delta_stream.status_summary(),
        "cached_tickers": delta_stream.tickers,
        "cached_orderbooks": delta_stream.orderbooks,
        "cached_trades": {k: list(v) for k, v in delta_stream.trades.items()},
    }


@router.post("/test-rest")
def test_rest(symbol: str = Query(default="BTCUSD"), db: Session = Depends(get_db)):
    return test_delta_rest_connection(db, symbol=symbol)


@router.post("/test-ws")
async def test_ws(db: Session = Depends(get_db)):
    return await test_delta_ws_connection(db)
