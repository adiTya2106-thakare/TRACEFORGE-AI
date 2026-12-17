"""Real Delta Exchange India public REST & WebSocket market-data integration.

Official verified India endpoints (docs.delta.exchange):
- Production REST: https://api.india.delta.exchange
- Production WebSocket: wss://socket.india.delta.exchange
  (Note: wss://public-socket.india.delta.exchange rejects v2/ticker channel subscriptions
   with 'subscription forbidden on this invalid channel'; socket.india.delta.exchange
   streams v2/ticker, l2_orderbook, and all_trades cleanly.)
- Testnet REST: https://cdn-ind.testnet.deltaex.org

SAFETY & DATA INTEGRITY:
- Public market data only; requires zero private trading credentials.
- Never fabricates or presents simulated prices as live market data.
- Clearly labels offline recorded fallback snapshots when venue connectivity is unavailable.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
import websockets
from sqlalchemy.orm import Session

from app.config import (
    DELTA_INDIA_REST_URL,
    DELTA_INDIA_TESTNET_REST_URL,
    DELTA_INDIA_WS_URL,
    is_delta_testnet_configured,
)
from app.models import IntegrationEventLog, MarketSnapshot
from app.services.ws_manager import ws_manager

logger = logging.getLogger("traceforge.delta_market")

SUPPORTED_SYMBOLS = ("BTCUSD", "ETHUSD", "SOLUSD")
STALE_THRESHOLD_SECONDS = 20.0


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _normalize_delta_ts(raw_ts: Any) -> str:
    """Normalize Delta microsecond/second/ISO timestamps into ISO-8601 UTC."""
    if raw_ts is None:
        return datetime.now(timezone.utc).isoformat()
    if isinstance(raw_ts, str):
        if raw_ts.isdigit():
            raw_ts = int(raw_ts)
        else:
            return raw_ts
    if isinstance(raw_ts, (int, float)):
        val = float(raw_ts)
        if val > 1e14:  # microseconds
            val = val / 1_000_000.0
        elif val > 1e11:  # milliseconds
            val = val / 1_000.0
        return datetime.fromtimestamp(val, tz=timezone.utc).isoformat()
    return datetime.now(timezone.utc).isoformat()


def log_integration_event(
    db: Session,
    integration_name: str,
    status: str,
    message: str,
    latency_ms: Optional[float] = None,
    detail: Optional[dict[str, Any]] = None,
):
    row = IntegrationEventLog(
        log_id=f"ilg_{uuid.uuid4().hex[:10]}",
        integration_name=integration_name,
        status=status,
        latency_ms=latency_ms,
        message=message,
        detail=detail or {},
    )
    db.add(row)
    db.commit()


class DeltaMarketStreamManager:
    """Maintains live Delta India WebSocket subscriptions & latest normalized snapshots."""

    def __init__(self):
        self.ws_url = DELTA_INDIA_WS_URL
        self.connection_state = "DISCONNECTED"  # CONNECTED | CONNECTING | RECONNECTING | DISCONNECTED | ERROR
        self.last_message_at: Optional[datetime] = None
        self.last_heartbeat_at: Optional[datetime] = None
        self.last_error: Optional[str] = None
        self.reconnect_attempts: int = 0
        self.last_raw_message_preview: Optional[dict[str, Any]] = None
        self.tickers: dict[str, dict[str, Any]] = {}
        self.orderbooks: dict[str, dict[str, Any]] = {}
        self.trades: dict[str, deque] = {sym: deque(maxlen=40) for sym in SUPPORTED_SYMBOLS}
        self._task: Optional[asyncio.Task] = None
        self._stop_event: Optional[asyncio.Event] = None

    def is_stale(self) -> bool:
        if self.last_message_at is None:
            return True
        age = (datetime.now(timezone.utc) - self.last_message_at).total_seconds()
        return age > STALE_THRESHOLD_SECONDS

    def status_summary(self) -> dict[str, Any]:
        stale = self.is_stale()
        effective = self.connection_state
        if self.connection_state == "CONNECTED" and stale:
            effective = "STALE"
        return {
            "endpoint": self.ws_url,
            "connection_state": effective,
            "raw_state": self.connection_state,
            "is_connected": self.connection_state == "CONNECTED" and not stale,
            "is_stale": stale,
            "last_message_at": self.last_message_at.isoformat() if self.last_message_at else None,
            "last_heartbeat_at": self.last_heartbeat_at.isoformat() if self.last_heartbeat_at else None,
            "reconnect_attempts": self.reconnect_attempts,
            "last_error": self.last_error,
            "subscribed_symbols": list(SUPPORTED_SYMBOLS),
            "last_message_preview": self.last_raw_message_preview,
        }

    async def start(self):
        if self._task is not None and not self._task.done():
            return
        self._stop_event = asyncio.Event()
        self._task = asyncio.create_task(self._run_loop())

    async def stop(self):
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        self.connection_state = "DISCONNECTED"

    async def _run_loop(self):
        backoff = 2.0
        while self._stop_event and not self._stop_event.is_set():
            try:
                self.connection_state = "RECONNECTING" if self.reconnect_attempts > 0 else "CONNECTING"
                async with websockets.connect(self.ws_url, open_timeout=10, ping_interval=20, ping_timeout=10) as ws:
                    self.connection_state = "CONNECTED"
                    self.last_error = None
                    self.reconnect_attempts = 0
                    backoff = 2.0

                    await ws.send(json.dumps({"type": "enable_heartbeat"}))
                    await ws.send(
                        json.dumps({
                            "type": "subscribe",
                            "payload": {
                                "channels": [
                                    {"name": "v2/ticker", "symbols": list(SUPPORTED_SYMBOLS)},
                                    {"name": "l2_orderbook", "symbols": ["BTCUSD", "ETHUSD"]},
                                    {"name": "all_trades", "symbols": ["BTCUSD", "ETHUSD"]},
                                ]
                            },
                        })
                    )

                    while not self._stop_event.is_set():
                        raw = await asyncio.wait_for(ws.recv(), timeout=35.0)
                        self._handle_message(raw)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                self.connection_state = "RECONNECTING"
                self.reconnect_attempts += 1
                self.last_error = f"{type(exc).__name__}: {str(exc)[:140]}"
                logger.warning("Delta WS reconnect #%d (%s)", self.reconnect_attempts, self.last_error)
                await asyncio.sleep(min(backoff, 30.0))
                backoff = min(backoff * 2.0, 30.0)

    def _handle_message(self, raw: str):
        now = datetime.now(timezone.utc)
        self.last_message_at = now
        try:
            msg = json.loads(raw)
        except Exception:
            return

        msg_type = msg.get("type")
        if msg_type == "heartbeat":
            self.last_heartbeat_at = now
            return
        if msg_type == "subscriptions":
            self.last_raw_message_preview = {"type": "subscriptions", "channels": msg.get("channels", [])}
            return

        symbol = msg.get("symbol")
        if not symbol:
            return

        if msg_type == "v2/ticker":
            quotes = msg.get("quotes") or {}
            best_bid = _to_float(quotes.get("best_bid"))
            best_ask = _to_float(quotes.get("best_ask"))
            close_px = _to_float(msg.get("close"))
            open_px = _to_float(msg.get("open"))
            pct = None
            if close_px and open_px and open_px != 0:
                pct = round(((close_px - open_px) / open_px) * 100.0, 3)
            spread = round(best_ask - best_bid, 4) if (best_bid is not None and best_ask is not None) else None

            normalized = {
                "symbol": symbol,
                "last_price": close_px,
                "mark_price": _to_float(msg.get("mark_price")),
                "spot_price": _to_float(msg.get("spot_price")),
                "open_24h": open_px,
                "high_24h": _to_float(msg.get("high")),
                "low_24h": _to_float(msg.get("low")),
                "price_change_24h_pct": pct,
                "best_bid": best_bid,
                "best_ask": best_ask,
                "spread": spread,
                "volume_24h": _to_float(msg.get("volume")),
                "turnover_usd": _to_float(msg.get("turnover_usd")),
                "funding_rate": _to_float(msg.get("funding_rate")),
                "exchange_timestamp": _normalize_delta_ts(msg.get("timestamp")),
                "received_at": now.isoformat(),
                "is_live": True,
                "source": "delta_india_ws",
            }
            self.tickers[symbol] = normalized
            self.last_raw_message_preview = {
                "type": "v2/ticker",
                "symbol": symbol,
                "close": close_px,
                "best_bid": best_bid,
                "best_ask": best_ask,
                "ts": normalized["exchange_timestamp"],
            }
            ws_manager.broadcast_sync({"type": "DELTA_MARKET_UPDATE", "channel": "v2/ticker", "data": normalized})

        elif msg_type == "l2_orderbook":
            buys = [
                {"price": _to_float(b.get("limit_price") or b.get("price")), "size": _to_float(b.get("size")), "depth": _to_float(b.get("depth"))}
                for b in (msg.get("buy") or [])[:12]
            ]
            sells = [
                {"price": _to_float(s.get("limit_price") or s.get("price")), "size": _to_float(s.get("size")), "depth": _to_float(s.get("depth"))}
                for s in (msg.get("sell") or [])[:12]
            ]
            ob_data = {
                "symbol": symbol,
                "bids": buys,
                "asks": sells,
                "exchange_timestamp": _normalize_delta_ts(msg.get("timestamp")),
                "received_at": now.isoformat(),
                "is_live": True,
                "source": "delta_india_ws",
            }
            self.orderbooks[symbol] = ob_data
            self.last_raw_message_preview = {
                "type": "l2_orderbook",
                "symbol": symbol,
                "top_bid": buys[0] if buys else None,
                "top_ask": sells[0] if sells else None,
            }
            ws_manager.broadcast_sync({"type": "DELTA_MARKET_UPDATE", "channel": "l2_orderbook", "data": ob_data})

        elif msg_type == "all_trades":
            if "trades" in msg and isinstance(msg["trades"], list):
                for tr in reversed(msg["trades"][:25]):
                    self.trades.setdefault(symbol, deque(maxlen=40)).appendleft({
                        "symbol": symbol,
                        "price": _to_float(tr.get("price")),
                        "size": _to_float(tr.get("size")),
                        "buyer_role": tr.get("buyer_role"),
                        "seller_role": tr.get("seller_role"),
                        "timestamp": _normalize_delta_ts(tr.get("timestamp")),
                    })
            else:
                trade_item = {
                    "symbol": symbol,
                    "price": _to_float(msg.get("price")),
                    "size": _to_float(msg.get("size")),
                    "buyer_role": msg.get("buyer_role"),
                    "seller_role": msg.get("seller_role"),
                    "timestamp": _normalize_delta_ts(msg.get("timestamp")),
                }
                self.trades.setdefault(symbol, deque(maxlen=40)).appendleft(trade_item)
                ws_manager.broadcast_sync({"type": "DELTA_MARKET_UPDATE", "channel": "all_trades", "data": trade_item})


delta_stream = DeltaMarketStreamManager()


def fetch_live_market_snapshot(db: Session, symbol: str = "BTCUSD", persist: bool = True) -> dict[str, Any]:
    """Fetch real public ticker, L2 orderbook, and recent trades from Delta Exchange India REST."""
    sym = symbol.upper()
    t0 = time.perf_counter()
    try:
        with httpx.Client(base_url=DELTA_INDIA_REST_URL, timeout=8.0) as client:
            r_tk = client.get(f"/v2/tickers/{sym}")
            r_ob = client.get(f"/v2/l2orderbook/{sym}")
            r_tr = client.get(f"/v2/trades/{sym}")
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

            if r_tk.status_code == 429 or r_ob.status_code == 429:
                raise RuntimeError("Delta India REST rate limit (HTTP 429) reached")

            r_tk.raise_for_status()
            tk = r_tk.json().get("result") or {}
            ob = (r_ob.json().get("result") or {}) if r_ob.status_code == 200 else {}
            tr_raw = (r_tr.json().get("result") or []) if r_tr.status_code == 200 else []

        quotes = tk.get("quotes") or {}
        best_bid = _to_float(quotes.get("best_bid"))
        best_ask = _to_float(quotes.get("best_ask"))
        close_px = _to_float(tk.get("close"))
        open_px = _to_float(tk.get("open"))
        pct = round(((close_px - open_px) / open_px) * 100.0, 3) if (close_px and open_px) else None
        spread = round(best_ask - best_bid, 4) if (best_bid is not None and best_ask is not None) else None

        bids = [
            {"price": _to_float(b.get("price") or b.get("limit_price")), "size": _to_float(b.get("size")), "depth": _to_float(b.get("depth"))}
            for b in (ob.get("buy") or [])[:12]
        ]
        asks = [
            {"price": _to_float(a.get("price") or a.get("limit_price")), "size": _to_float(a.get("size")), "depth": _to_float(a.get("depth"))}
            for a in (ob.get("sell") or [])[:12]
        ]
        trades = [
            {
                "symbol": sym,
                "price": _to_float(t.get("price")),
                "size": _to_float(t.get("size")),
                "buyer_role": t.get("buyer_role"),
                "seller_role": t.get("seller_role"),
                "timestamp": _normalize_delta_ts(t.get("timestamp")),
            }
            for t in tr_raw[:25]
        ]

        exch_ts = _normalize_delta_ts(tk.get("time") or tk.get("timestamp"))
        now = datetime.now(timezone.utc)

        if persist:
            snap = MarketSnapshot(
                snapshot_id=f"mkt_{uuid.uuid4().hex[:10]}",
                symbol=sym,
                source_env="delta_india_live",
                last_price=close_px,
                mark_price=_to_float(tk.get("mark_price")),
                price_change_24h_pct=pct,
                best_bid=best_bid,
                best_ask=best_ask,
                spread=spread,
                volume_24h=_to_float(tk.get("volume")),
                bids_json=bids,
                asks_json=asks,
                recent_trades_json=trades,
                latency_ms=latency_ms,
                exchange_timestamp=exch_ts,
                is_live=True,
                captured_at=now,
            )
            db.add(snap)
            db.commit()

        # Seed stream manager cache so WS + REST stay cohesive
        if sym in SUPPORTED_SYMBOLS:
            delta_stream.tickers[sym] = {
                "symbol": sym,
                "last_price": close_px,
                "mark_price": _to_float(tk.get("mark_price")),
                "spot_price": _to_float(tk.get("spot_price")),
                "open_24h": open_px,
                "high_24h": _to_float(tk.get("high")),
                "low_24h": _to_float(tk.get("low")),
                "price_change_24h_pct": pct,
                "best_bid": best_bid,
                "best_ask": best_ask,
                "spread": spread,
                "volume_24h": _to_float(tk.get("volume")),
                "funding_rate": _to_float(tk.get("funding_rate")),
                "exchange_timestamp": exch_ts,
                "received_at": now.isoformat(),
                "is_live": True,
                "source": "delta_india_rest",
            }
            delta_stream.orderbooks[sym] = {
                "symbol": sym,
                "bids": bids,
                "asks": asks,
                "exchange_timestamp": exch_ts,
                "received_at": now.isoformat(),
                "is_live": True,
                "source": "delta_india_rest",
            }
            if trades and not delta_stream.trades.get(sym):
                delta_stream.trades[sym] = deque(trades, maxlen=40)

        return {
            "available": True,
            "is_live": True,
            "source_label": "LIVE DELTA EXCHANGE INDIA",
            "source_env": "delta_india_live",
            "symbol": sym,
            "last_price": close_px,
            "mark_price": _to_float(tk.get("mark_price")),
            "spot_price": _to_float(tk.get("spot_price")),
            "price_change_24h_pct": pct,
            "high_24h": _to_float(tk.get("high")),
            "low_24h": _to_float(tk.get("low")),
            "best_bid": best_bid,
            "best_ask": best_ask,
            "spread": spread,
            "volume_24h": _to_float(tk.get("volume")),
            "funding_rate": _to_float(tk.get("funding_rate")),
            "bids": bids,
            "asks": asks,
            "recent_trades": trades,
            "latency_ms": latency_ms,
            "exchange_timestamp": exch_ts,
            "captured_at": now.isoformat(),
            "ws_status": delta_stream.status_summary(),
            "error": None,
        }
    except Exception as exc:
        err_msg = f"{type(exc).__name__}: {str(exc)[:180]}"
        logger.warning("Delta India REST unavailable for %s: %s", sym, err_msg)
        last_saved = (
            db.query(MarketSnapshot)
            .filter(MarketSnapshot.symbol == sym)
            .order_by(MarketSnapshot.captured_at.desc())
            .first()
        )
        return {
            "available": False,
            "is_live": False,
            "source_label": "LIVE FEED DISCONNECTED",
            "source_env": "disconnected",
            "symbol": sym,
            "last_price": None,
            "bids": [],
            "asks": [],
            "recent_trades": [],
            "latency_ms": None,
            "exchange_timestamp": None,
            "captured_at": None,
            "ws_status": delta_stream.status_summary(),
            "error": err_msg,
            "recorded_fallback_available": last_saved is not None,
            "recorded_fallback": {
                "snapshot_id": last_saved.snapshot_id,
                "symbol": last_saved.symbol,
                "source_label": "RECORDED OFFLINE SNAPSHOT (NOT LIVE)",
                "last_price": last_saved.last_price,
                "best_bid": last_saved.best_bid,
                "best_ask": last_saved.best_ask,
                "spread": last_saved.spread,
                "bids": last_saved.bids_json,
                "asks": last_saved.asks_json,
                "recent_trades": last_saved.recent_trades_json,
                "captured_at": last_saved.captured_at.isoformat(),
            } if last_saved else None,
        }


def fetch_live_candles(symbol: str = "BTCUSD", resolution: str = "5m", hours: int = 4) -> dict[str, Any]:
    """Fetch real OHLCV candles from Delta Exchange India /v2/history/candles."""
    sym = symbol.upper()
    end_s = int(time.time())
    start_s = end_s - (hours * 3600)
    t0 = time.perf_counter()
    try:
        with httpx.Client(base_url=DELTA_INDIA_REST_URL, timeout=8.0) as client:
            res = client.get(
                "/v2/history/candles",
                params={"symbol": sym, "resolution": resolution, "start": start_s, "end": end_s},
            )
            res.raise_for_status()
            rows = res.json().get("result") or []
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        candles = sorted(
            [
                {
                    "time": r.get("time"),
                    "label": datetime.fromtimestamp(int(r["time"]), tz=timezone.utc).strftime("%H:%M"),
                    "open": _to_float(r.get("open")),
                    "high": _to_float(r.get("high")),
                    "low": _to_float(r.get("low")),
                    "close": _to_float(r.get("close")),
                    "volume": _to_float(r.get("volume")),
                }
                for r in rows
                if r.get("time") is not None
            ],
            key=lambda x: x["time"],
        )
        return {
            "available": True,
            "is_live": True,
            "symbol": sym,
            "resolution": resolution,
            "latency_ms": latency_ms,
            "candles": candles,
            "error": None,
        }
    except Exception as exc:
        return {
            "available": False,
            "is_live": False,
            "symbol": sym,
            "resolution": resolution,
            "latency_ms": None,
            "candles": [],
            "error": f"{type(exc).__name__}: {str(exc)[:160]}",
        }


def fetch_live_products() -> dict[str, Any]:
    """Fetch perpetual futures product metadata from Delta Exchange India."""
    t0 = time.perf_counter()
    try:
        with httpx.Client(base_url=DELTA_INDIA_REST_URL, timeout=8.0) as client:
            res = client.get(
                "/v2/products",
                params={"contract_types": "perpetual_futures", "states": "live"},
            )
            res.raise_for_status()
            items = res.json().get("result") or []
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        filtered = [
            {
                "id": p.get("id"),
                "symbol": p.get("symbol"),
                "description": p.get("description"),
                "tick_size": p.get("tick_size"),
                "contract_value": p.get("contract_value"),
                "contract_type": p.get("contract_type"),
                "state": p.get("state"),
            }
            for p in items
            if p.get("symbol") in {"BTCUSD", "ETHUSD", "SOLUSD", "XRPUSD", "BNBUSD"}
        ]
        return {
            "available": True,
            "total_live_perpetuals": len(items),
            "latency_ms": latency_ms,
            "featured_products": filtered,
            "error": None,
        }
    except Exception as exc:
        return {
            "available": False,
            "total_live_perpetuals": 0,
            "latency_ms": None,
            "featured_products": [],
            "error": f"{type(exc).__name__}: {str(exc)[:160]}",
        }


def test_delta_rest_connection(db: Session, symbol: str = "BTCUSD") -> dict[str, Any]:
    """Execute a live REST connectivity test against api.india.delta.exchange."""
    snap = fetch_live_market_snapshot(db, symbol=symbol, persist=True)
    ok = bool(snap.get("available"))
    log_integration_event(
        db,
        integration_name="delta_rest",
        status="CONNECTED" if ok else "ERROR",
        latency_ms=snap.get("latency_ms"),
        message=(
            f"Delta India REST {symbol}: last=${snap.get('last_price')}, bid=${snap.get('best_bid')}, ask=${snap.get('best_ask')}"
            if ok
            else f"Delta India REST check failed: {snap.get('error')}"
        ),
        detail={"symbol": symbol, "exchange_timestamp": snap.get("exchange_timestamp")},
    )
    return snap


async def test_delta_ws_connection(db: Session) -> dict[str, Any]:
    """Perform a live WebSocket subscription check on wss://socket.india.delta.exchange."""
    t0 = time.perf_counter()
    try:
        async with websockets.connect(DELTA_INDIA_WS_URL, open_timeout=8) as ws:
            await ws.send(json.dumps({"type": "enable_heartbeat"}))
            await ws.send(
                json.dumps({
                    "type": "subscribe",
                    "payload": {"channels": [{"name": "v2/ticker", "symbols": ["BTCUSD", "ETHUSD"]}]},
                })
            )
            received = []
            ticker_msg = None
            for _ in range(8):
                raw = await asyncio.wait_for(ws.recv(), timeout=6)
                parsed = json.loads(raw)
                received.append(parsed)
                if parsed.get("type") == "v2/ticker" and parsed.get("symbol"):
                    ticker_msg = parsed
                    break
            if ticker_msg is None:
                ticker_msg = received[-1]
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        log_integration_event(
            db,
            integration_name="delta_ws",
            status="CONNECTED",
            latency_ms=latency_ms,
            message=f"Delta India WS ({DELTA_INDIA_WS_URL}) subscribed and received {len(received)} live frames.",
            detail={"sample_type": ticker_msg.get("type"), "symbol": ticker_msg.get("symbol")},
        )
        return {
            "connected": True,
            "endpoint": DELTA_INDIA_WS_URL,
            "latency_ms": latency_ms,
            "sample_message": {
                "type": ticker_msg.get("type"),
                "symbol": ticker_msg.get("symbol"),
                "close": ticker_msg.get("close"),
                "timestamp": _normalize_delta_ts(ticker_msg.get("timestamp")),
            },
            "checked_at": datetime.now(timezone.utc).isoformat(),
            "error": None,
        }
    except Exception as exc:
        err = f"{type(exc).__name__}: {str(exc)[:160]}"
        log_integration_event(
            db,
            integration_name="delta_ws",
            status="ERROR",
            message=f"Delta India WS check failed: {err}",
        )
        return {
            "connected": False,
            "endpoint": DELTA_INDIA_WS_URL,
            "latency_ms": None,
            "sample_message": None,
            "checked_at": datetime.now(timezone.utc).isoformat(),
            "error": err,
        }


def test_delta_testnet_connection(db: Session) -> dict[str, Any]:
    """Check official Delta India Testnet public REST endpoint & credential readiness."""
    t0 = time.perf_counter()
    creds_configured = is_delta_testnet_configured()
    try:
        with httpx.Client(base_url=DELTA_INDIA_TESTNET_REST_URL, timeout=8.0) as client:
            res = client.get("/v2/tickers/BTCUSD")
            res.raise_for_status()
            tk = res.json().get("result") or {}
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        msg = (
            f"Delta India Testnet reachable ({DELTA_INDIA_TESTNET_REST_URL}); "
            f"testnet credentials={'CONFIGURED (read-only)' if creds_configured else 'NOT SET (public endpoint verified)'}."
        )
        log_integration_event(
            db,
            integration_name="delta_testnet",
            status="CONNECTED" if creds_configured else "PUBLIC_ONLY",
            latency_ms=latency_ms,
            message=msg,
            detail={"btc_mark_price": tk.get("mark_price"), "credentials_configured": creds_configured},
        )
        return {
            "reachable": True,
            "endpoint": DELTA_INDIA_TESTNET_REST_URL,
            "credentials_configured": creds_configured,
            "mode": "READ_ONLY_TESTNET_PUBLIC_VERIFIED",
            "latency_ms": latency_ms,
            "sample_ticker": {"symbol": "BTCUSD", "mark_price": tk.get("mark_price"), "close": tk.get("close")},
            "note": (
                "Official Delta India Testnet is reachable. Live order placement remains strictly disabled "
                "in TRACEFORGE AI; all execution traces remain locally simulated."
            ),
            "checked_at": datetime.now(timezone.utc).isoformat(),
            "error": None,
        }
    except Exception as exc:
        err = f"{type(exc).__name__}: {str(exc)[:160]}"
        log_integration_event(db, integration_name="delta_testnet", status="ERROR", message=err)
        return {
            "reachable": False,
            "endpoint": DELTA_INDIA_TESTNET_REST_URL,
            "credentials_configured": creds_configured,
            "mode": "UNAVAILABLE",
            "latency_ms": None,
            "error": err,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
