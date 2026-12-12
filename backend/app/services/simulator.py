"""Interactive Custom Scenario Simulator (Scenario Lab backend engine)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, Trace
from app.schemas import CustomSimulationRequest, CustomSimulationResponseOut, InvestigationOut
from app.services.correlation import compute_payload_hash, recompute_trace_metrics, sanitize_payload
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace
from app.services.serializers import serialize_trace_detail
from app.services.ws_manager import ws_manager


BASE_PRICES = {
    "BTC-PERP": 94250.0,
    "ETH-PERP": 3420.0,
    "SOL-PERP": 198.5,
    "BTC-OPT-SIM": 1450.0,
}


def run_custom_simulation(
    db: Session, req: CustomSimulationRequest
) -> CustomSimulationResponseOut:
    """Dynamically simulate a trading execution trace based on judge/user parameters."""
    short_id = uuid.uuid4().hex[:8]
    trace_id = f"trc_delta_sim_{short_id}"
    signal_id = f"sig_lab_{short_id}"
    base_ts = datetime.now(timezone.utc)
    mid_price = BASE_PRICES.get(req.instrument, 100.0)

    wh_payload = {
        "strategy": "Scenario_Lab_Custom_v1",
        "signal_id": signal_id,
        "action": req.side,
        "instrument": req.instrument,
        "qty": req.intended_qty,
        "order_type": "MARKET",
        "api_secret": "sim_lab_secret_redacted",
    }
    sanitized_wh = sanitize_payload(wh_payload)
    wh_hash = compute_payload_hash(sanitized_wh)

    trace = Trace(
        trace_id=trace_id,
        bot_id=req.bot_id,
        instrument=req.instrument,
        strategy_name="Scenario_Lab_Custom_v1",
        expected_side=req.side,
        expected_qty=req.intended_qty,
        observed_qty=0.0,
        expected_order_count=1,
        observed_order_count=0,
        execution_result="IN_PROGRESS",
        status="ACTIVE",
        is_simulated=True,
        scenario_key=f"custom_sim_{short_id}",
        started_at=base_ts,
    )
    db.add(trace)
    db.flush()

    seq = 0

    def add_ev(
        *,
        event_type: str,
        offset_ms: int,
        source: str,
        status: str,
        payload: dict,
        summary: str,
        order_id: str | None = None,
        branch_id: str = "main",
        corr: dict | None = None,
    ):
        nonlocal seq
        seq += 1
        san = sanitize_payload(payload)
        db.add(
            ExecutionEvent(
                trace_id=trace_id,
                event_id=f"evt_lab_{short_id}_{seq:02d}",
                event_type=event_type,
                sequence_index=seq,
                branch_id=branch_id,
                bot_id=req.bot_id,
                instrument=req.instrument,
                order_id=order_id,
                event_timestamp=base_ts + timedelta(milliseconds=offset_ms),
                timestamp_precision="millisecond",
                is_simulated_timestamp=True,
                source=source,
                payload_hash=compute_payload_hash(san),
                sanitized_payload=san,
                status=status,
                correlation_info=corr or {"signal_id": signal_id},
                related_event_ids=[],
                evidence_summary=summary,
            )
        )

    # 1. Initial Signal
    add_ev(
        event_type="SIGNAL_RECEIVED",
        offset_ms=0,
        source="TradingView",
        status="SUCCESS",
        payload={"signal_id": signal_id, "side": req.side, "qty": req.intended_qty, "instrument": req.instrument, "expected_price": mid_price},
        summary=f"Signal fired {req.side} {req.intended_qty:g} {req.instrument} @ {mid_price}.",
    )

    # Process webhook deliveries (1..N)
    dedup_window_ms = req.idempotency_window_sec * 1000
    orders_created = 0

    for attempt in range(1, req.webhook_deliveries + 1):
        wh_offset = 150 + (attempt - 1) * req.retry_interval_ms
        branch = "main" if attempt == 1 else f"retry-branch-{attempt - 1}"
        within_window = (wh_offset - 150) <= dedup_window_ms

        if attempt > 1 and req.idempotency_enabled and within_window:
            add_ev(
                event_type="WEBHOOK_RECEIVED",
                offset_ms=wh_offset,
                source="WebhookGateway",
                status="DEDUPLICATED",
                payload=wh_payload,
                branch_id=branch,
                corr={"signal_id": signal_id, "attempt": attempt, "idempotency_hit": True},
                summary=(
                    f"Attempt #{attempt} intercepted by {req.idempotency_window_sec}s idempotency guard "
                    f"(SHA-256 {wh_hash[:12]}...)."
                ),
            )
            continue

        add_ev(
            event_type="WEBHOOK_RECEIVED",
            offset_ms=wh_offset,
            source="WebhookGateway",
            status="SUCCESS" if attempt == 1 else "DUPLICATE",
            payload=wh_payload,
            branch_id=branch,
            corr={"signal_id": signal_id, "attempt": attempt},
            summary=f"Webhook delivery attempt #{attempt} received by simulated bot gateway.",
        )

        # Auth check
        if not req.auth_valid:
            add_ev(
                event_type="AUTH_CHECK",
                offset_ms=wh_offset + 50,
                source="AuthGuard",
                status="ERROR",
                payload={"reason": "Invalid or expired HMAC signature/timestamp in simulated request"},
                branch_id=branch,
                summary="Authentication check failed: expired timestamp / invalid signature.",
            )
            continue

        add_ev(
            event_type="AUTH_CHECK",
            offset_ms=wh_offset + 50,
            source="AuthGuard",
            status="SUCCESS",
            payload={"signature_valid": True},
            branch_id=branch,
            summary="Simulated HMAC authentication succeeded.",
        )

        # Rate limit check
        if req.rate_limit_hit:
            add_ev(
                event_type="RATE_LIMIT_CHECK",
                offset_ms=wh_offset + 90,
                source="RateLimiter",
                status="ERROR",
                payload={"reason": "HTTP 429 Too Many Requests (simulated quota exhausted)"},
                branch_id=branch,
                summary="Rate limit exceeded (HTTP 429); order blocked.",
            )
            add_ev(
                event_type="ORDER_REJECTED",
                offset_ms=wh_offset + 130,
                source="DeltaExchangeSim",
                status="ERROR",
                order_id=f"ord_lab_{short_id}_rej{attempt}",
                payload={"reason": "HTTP 429 rate limit exceeded"},
                branch_id=branch,
                summary="Simulated exchange rejected request due to HTTP 429 rate limit.",
            )
            continue

        add_ev(
            event_type="RATE_LIMIT_CHECK",
            offset_ms=wh_offset + 90,
            source="RateLimiter",
            status="SUCCESS",
            payload={"remaining_quota": 45},
            branch_id=branch,
            summary="Rate limit check passed.",
        )

        # Submit order
        orders_created += 1
        oid = f"ord_lab_{short_id}_{orders_created:02d}"
        add_ev(
            event_type="ORDER_SUBMITTED",
            offset_ms=wh_offset + 140,
            source="AlgoBot",
            status="DUPLICATE" if orders_created > 1 else "SUCCESS",
            order_id=oid,
            payload={"order_id": oid, "side": req.side, "qty": req.intended_qty, "instrument": req.instrument},
            branch_id=branch,
            corr={"signal_id": signal_id, "client_order_id": f"cli_{short_id}_{orders_created}"},
            summary=f"Submitted order {oid} for {req.side} {req.intended_qty:g} {req.instrument}.",
        )

        ack_offset = wh_offset + 140 + req.ack_delay_ms
        is_delayed = req.ack_delay_ms >= 2000
        add_ev(
            event_type="EXCHANGE_ACK",
            offset_ms=ack_offset,
            source="DeltaExchangeSim",
            status="DELAYED" if is_delayed else "SUCCESS",
            order_id=oid,
            payload={"order_id": oid, "latency_ms": req.ack_delay_ms, "ack_status": "ACCEPTED"},
            branch_id=branch,
            summary=(
                f"Exchange ACK delayed by {req.ack_delay_ms} ms."
                if is_delayed
                else f"Exchange acknowledged {oid} in {req.ack_delay_ms} ms."
            ),
        )

        fill_offset = ack_offset + 110
        if req.liquidity_profile == "THIN":
            partial_qty = round(req.intended_qty * 0.45, 4)
            add_ev(
                event_type="ORDER_PARTIALLY_FILLED",
                offset_ms=fill_offset,
                source="DeltaExchangeSim",
                status="WARNING",
                order_id=oid,
                payload={
                    "order_id": oid,
                    "filled_qty": partial_qty,
                    "unfilled_qty": round(req.intended_qty - partial_qty, 4),
                    "avg_price": round(mid_price * 1.0008, 2),
                    "reason": "Thin top-of-book liquidity",
                },
                branch_id=branch,
                summary=f"Partial fill: {partial_qty:g} / {req.intended_qty:g} {req.instrument} filled under THIN depth.",
            )
        elif req.liquidity_profile == "SLIPPAGE_SHOCK":
            slip_bps = 68.0
            fill_px = round(mid_price * (1 + slip_bps / 10000.0 if req.side == "BUY" else 1 - slip_bps / 10000.0), 2)
            add_ev(
                event_type="ORDER_FILLED",
                offset_ms=fill_offset,
                source="DeltaExchangeSim",
                status="WARNING",
                order_id=oid,
                payload={
                    "order_id": oid,
                    "filled_qty": req.intended_qty,
                    "expected_price": mid_price,
                    "avg_price": fill_px,
                    "slippage_bps": slip_bps,
                },
                branch_id=branch,
                summary=f"Order {oid} filled {req.intended_qty:g} @ {fill_px} with {slip_bps} bps slippage.",
            )
        else:
            add_ev(
                event_type="ORDER_FILLED",
                offset_ms=fill_offset,
                source="DeltaExchangeSim",
                status="WARNING" if orders_created > 1 else "SUCCESS",
                order_id=oid,
                payload={
                    "order_id": oid,
                    "filled_qty": req.intended_qty,
                    "expected_price": mid_price,
                    "avg_price": mid_price,
                    "slippage_bps": 2.0,
                },
                branch_id=branch,
                summary=f"Order {oid} filled {req.intended_qty:g} {req.instrument} @ {mid_price}.",
            )

    db.flush()
    recompute_trace_metrics(db, trace)
    db.commit()

    inv = investigate_trace(db, trace_id)
    replay = get_or_create_replay(db, trace_id)
    generate_report_for_trace(db, trace_id)
    compute_pattern_intelligence(db)

    trace_detail = serialize_trace_detail(db, trace)
    ws_manager.broadcast_sync({
        "type": "SIMULATION_COMPLETED",
        "trace_id": trace.trace_id,
        "instrument": trace.instrument,
        "bot_id": trace.bot_id,
        "execution_result": trace_detail.execution_result,
        "event_count": trace_detail.event_count,
        "timestamp": base_ts.isoformat(),
    })
    summary = (
        f"Simulated {req.webhook_deliveries} webhook delivery(ies) for {req.side} {req.intended_qty:g} {req.instrument} "
        f"(idempotency={'ON' if req.idempotency_enabled else 'OFF'}). Result: {trace_detail.execution_result}, "
        f"observed={trace_detail.observed_qty:g} across {trace_detail.observed_order_count} order(s)."
    )

    return CustomSimulationResponseOut(
        trace=trace_detail,
        investigation=InvestigationOut.model_validate(inv),
        replay=replay,
        simulation_summary=summary,
    )
