"""Read-only schema adapters for TradingView webhooks and simulated Delta-style execution events.

SAFETY & ACCURACY NOTE:
- These adapters do NOT connect to the live Delta Exchange API or submit orders.
- Simulated Delta-style REST and WebSocket adapters translate local telemetry into
  TRACEFORGE AI's normalized EventIngestRequest format while keeping simulated sources
  explicitly distinguished from verified production integration.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from pydantic import BaseModel, Field

from app.schemas import EventIngestRequest


class TradingViewAlertPayload(BaseModel):
    strategy: str = Field(default="TV_Webhook_Strategy", max_length=128)
    signal_id: str = Field(..., min_length=2, max_length=64)
    bot_id: str = Field(default="bot_delta_btc_01", min_length=2, max_length=64)
    instrument: str = Field(default="BTC-PERP", min_length=2, max_length=64)
    action: str = Field(default="BUY", pattern="^(BUY|SELL|buy|sell)$")
    qty: float = Field(..., gt=0.0)
    order_type: str = Field(default="MARKET")
    limit_price: Optional[float] = None
    attempt: int = Field(default=1, ge=1)
    timestamp: Optional[datetime] = None


class DeltaSimulatedRestOrderEvent(BaseModel):
    """Simulated REST execution event schema (not a live Delta Exchange client)."""

    bot_id: str
    product_symbol: str
    order_id: str
    client_order_id: Optional[str] = None
    side: str
    size: float
    unfilled_size: float = 0.0
    limit_price: Optional[float] = None
    average_fill_price: Optional[float] = None
    state: str = Field(default="open", description="open | closed | rejected | cancelled")
    http_status: int = 200
    error_code: Optional[str] = None
    timestamp: Optional[datetime] = None


class DeltaSimulatedWsEvent(BaseModel):
    """Simulated WebSocket execution stream event schema."""

    channel: str = "orders"
    bot_id: str
    product_symbol: str
    order_id: str
    client_order_id: Optional[str] = None
    fill_qty: float = 0.0
    fill_price: Optional[float] = None
    event_status: str = "FILLED"
    timestamp: Optional[datetime] = None


class TradingViewWebhookAdapter:
    """Translates TradingView-style webhook alerts into normalized TRACEFORGE events."""

    @staticmethod
    def to_ingest_request(alert: TradingViewAlertPayload) -> EventIngestRequest:
        ts = alert.timestamp or datetime.now(timezone.utc)
        status = "DUPLICATE" if alert.attempt > 1 else "SUCCESS"
        branch = f"retry-branch-{alert.attempt - 1}" if alert.attempt > 1 else "main"
        return EventIngestRequest(
            event_type="WEBHOOK_RECEIVED",
            bot_id=alert.bot_id,
            instrument=alert.instrument,
            strategy_name=alert.strategy,
            expected_side=alert.action.upper(),
            expected_qty=alert.qty,
            branch_id=branch,
            event_timestamp=ts,
            timestamp_precision="millisecond",
            is_simulated_timestamp=True,
            source="TradingViewWebhookAdapter(Simulated)",
            status=status,
            payload=alert.model_dump(mode="json"),
            correlation_info={
                "signal_id": alert.signal_id,
                "attempt": alert.attempt,
                "adapter": "TradingViewWebhookAdapter",
            },
            evidence_summary=(
                f"TradingView webhook attempt #{alert.attempt} for "
                f"{alert.action.upper()} {alert.qty:g} {alert.instrument} (signal_id={alert.signal_id})."
            ),
        )


class DeltaSimulatedRestAdapter:
    """Translates simulated REST execution snapshots into normalized TRACEFORGE events."""

    @staticmethod
    def to_ingest_request(ev: DeltaSimulatedRestOrderEvent) -> EventIngestRequest:
        ts = ev.timestamp or datetime.now(timezone.utc)
        if ev.http_status == 429 or (ev.error_code and "rate" in ev.error_code.lower()):
            event_type = "ORDER_REJECTED"
            status = "ERROR"
        elif ev.state == "rejected":
            event_type = "ORDER_REJECTED"
            status = "ERROR"
        elif ev.state == "closed" and ev.unfilled_size > 0:
            event_type = "ORDER_PARTIALLY_FILLED"
            status = "WARNING"
        elif ev.state == "closed":
            event_type = "ORDER_FILLED"
            status = "SUCCESS"
        else:
            event_type = "ORDER_SUBMITTED"
            status = "SUCCESS"

        filled_qty = max(ev.size - ev.unfilled_size, 0.0) if ev.state == "closed" else 0.0
        return EventIngestRequest(
            event_type=event_type,
            bot_id=ev.bot_id,
            instrument=ev.product_symbol,
            expected_side=ev.side.upper(),
            expected_qty=ev.size,
            order_id=ev.order_id,
            event_timestamp=ts,
            timestamp_precision="millisecond",
            is_simulated_timestamp=True,
            source="DeltaSimulatedRestAdapter",
            status=status,
            payload={
                "order_id": ev.order_id,
                "client_order_id": ev.client_order_id,
                "qty": ev.size,
                "filled_qty": filled_qty,
                "unfilled_qty": ev.unfilled_size,
                "limit_price": ev.limit_price,
                "avg_price": ev.average_fill_price,
                "http_status": ev.http_status,
                "reason": ev.error_code or "",
            },
            correlation_info={
                "client_order_id": ev.client_order_id,
                "adapter": "DeltaSimulatedRestAdapter",
            },
            evidence_summary=f"Simulated REST {event_type} for {ev.order_id} (http={ev.http_status}).",
        )


class DeltaSimulatedWsAdapter:
    """Translates simulated WebSocket fill events into normalized TRACEFORGE events."""

    @staticmethod
    def to_ingest_request(ev: DeltaSimulatedWsEvent) -> EventIngestRequest:
        ts = ev.timestamp or datetime.now(timezone.utc)
        return EventIngestRequest(
            event_type="ORDER_FILLED" if ev.event_status == "FILLED" else "EXCHANGE_ACK",
            bot_id=ev.bot_id,
            instrument=ev.product_symbol,
            order_id=ev.order_id,
            event_timestamp=ts,
            timestamp_precision="millisecond",
            is_simulated_timestamp=True,
            source="DeltaSimulatedWsAdapter",
            status="SUCCESS",
            payload={
                "channel": ev.channel,
                "order_id": ev.order_id,
                "filled_qty": ev.fill_qty,
                "avg_price": ev.fill_price,
            },
            correlation_info={
                "client_order_id": ev.client_order_id,
                "adapter": "DeltaSimulatedWsAdapter",
            },
            evidence_summary=f"Simulated WS {ev.event_status} on {ev.order_id} ({ev.fill_qty} filled).",
        )


def get_adapter_examples() -> dict[str, Any]:
    return {
        "disclaimer": (
            "Simulated integration adapters only. No live Delta Exchange credentials are accepted "
            "or used, and no live orders are submitted."
        ),
        "tradingview_webhook_example": {
            "strategy": "TV_Breakout_Alpha_v4",
            "signal_id": "sig_tv_example_001",
            "bot_id": "bot_delta_btc_01",
            "instrument": "BTC-PERP",
            "action": "BUY",
            "qty": 2.0,
            "order_type": "MARKET",
            "attempt": 1,
        },
        "delta_simulated_rest_example": {
            "bot_id": "bot_delta_btc_01",
            "product_symbol": "BTC-PERP",
            "order_id": "ord_sim_rest_01",
            "client_order_id": "cli_sim_01",
            "side": "BUY",
            "size": 2.0,
            "unfilled_size": 0.0,
            "average_fill_price": 94218.0,
            "state": "closed",
            "http_status": 200,
        },
        "delta_simulated_ws_example": {
            "channel": "orders",
            "bot_id": "bot_delta_btc_01",
            "product_symbol": "BTC-PERP",
            "order_id": "ord_sim_rest_01",
            "fill_qty": 2.0,
            "fill_price": 94218.0,
            "event_status": "FILLED",
        },
    }
