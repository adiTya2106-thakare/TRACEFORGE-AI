"""Deterministic event correlation, payload sanitization, and idempotent ingestion."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import SAFETY_POLICY
from app.models import ExecutionEvent, SimulatedOrder, Trace, WebhookDelivery
from app.schemas import EventIngestRequest
from app.services.settings_service import get_or_create_settings
from app.services.ws_manager import ws_manager


def generate_trace_id() -> str:
    return f"trc_delta_{uuid.uuid4().hex[:10]}"


def generate_event_id() -> str:
    return f"evt_{uuid.uuid4().hex[:12]}"


def sanitize_payload(data: Any) -> Any:
    """Recursively redact sensitive keys so credentials never enter storage or UI."""
    if isinstance(data, dict):
        sanitized: dict[str, Any] = {}
        for key, value in data.items():
            lowered = str(key).lower().strip()
            if any(sensitive in lowered for sensitive in SAFETY_POLICY.sensitive_header_keys):
                sanitized[key] = "[REDACTED_SENSITIVE]"
            else:
                sanitized[key] = sanitize_payload(value)
        return sanitized
    if isinstance(data, list):
        return [sanitize_payload(item) for item in data]
    return data


def compute_payload_hash(payload: dict[str, Any]) -> str:
    """Compute a deterministic SHA-256 hash for canonical JSON payload comparison."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def ensure_utc(dt: Optional[datetime]) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _find_matching_trace(
    db: Session,
    req: EventIngestRequest,
    payload_hash: str,
    event_ts: datetime,
) -> tuple[Optional[Trace], str]:
    """Deterministic correlation across explicit trace_id, correlation keys, or payload hash."""
    if req.trace_id:
        existing = db.query(Trace).filter(Trace.trace_id == req.trace_id).first()
        if existing:
            return existing, "Explicit trace_id match"

    signal_id = req.correlation_info.get("signal_id")
    client_order_id = req.correlation_info.get("client_order_id")

    candidate_traces = (
        db.query(Trace)
        .filter(Trace.bot_id == req.bot_id, Trace.instrument == req.instrument)
        .order_by(Trace.started_at.desc())
        .limit(20)
        .all()
    )

    for trace in candidate_traces:
        for ev in trace.events:
            if req.order_id and ev.order_id and ev.order_id == req.order_id:
                return trace, f"Matched existing order_id={req.order_id}"
            if signal_id and ev.correlation_info.get("signal_id") == signal_id:
                return trace, f"Matched correlation signal_id={signal_id}"
            if client_order_id and ev.correlation_info.get("client_order_id") == client_order_id:
                return trace, f"Matched correlation client_order_id={client_order_id}"

    # Match duplicate/retried webhooks with identical sanitized payload hash within 180s
    if req.event_type in {"WEBHOOK_DISPATCHED", "WEBHOOK_RECEIVED", "SIGNAL_RECEIVED"}:
        window_start = event_ts - timedelta(seconds=180)
        window_end = event_ts + timedelta(seconds=180)
        for trace in candidate_traces:
            for ev in trace.events:
                ev_ts = ensure_utc(ev.event_timestamp)
                if ev.payload_hash == payload_hash and window_start <= ev_ts <= window_end:
                    return trace, "Correlated via matching SHA-256 payload hash within 180s window"

    return None, "Created new unified execution trace"


def sync_deliveries_and_orders(db: Session, trace: Trace, events: list[ExecutionEvent]):
    """Keep WebhookDelivery and SimulatedOrder tables synchronized with trace events."""
    db.query(WebhookDelivery).filter(WebhookDelivery.trace_id == trace.trace_id).delete()
    db.query(SimulatedOrder).filter(SimulatedOrder.trace_id == trace.trace_id).delete()

    attempt_num = 0
    seen_wh_hashes: set[str] = set()
    orders_map: dict[str, SimulatedOrder] = {}

    for ev in events:
        payload = ev.sanitized_payload or {}
        if ev.event_type == "WEBHOOK_RECEIVED":
            attempt_num += 1
            is_dup = ev.payload_hash in seen_wh_hashes or ev.status in {"DUPLICATE", "DEDUPLICATED"}
            seen_wh_hashes.add(ev.payload_hash)
            db.add(
                WebhookDelivery(
                    delivery_id=f"whd_{ev.event_id}",
                    trace_id=trace.trace_id,
                    event_id=ev.event_id,
                    attempt_number=int(ev.correlation_info.get("attempt") or attempt_num),
                    payload_hash=ev.payload_hash,
                    ack_latency_ms=payload.get("ack_latency_ms"),
                    deduplicated=(ev.status == "DEDUPLICATED"),
                    status=ev.status if not is_dup else ("DEDUPLICATED" if ev.status == "DEDUPLICATED" else "DUPLICATE"),
                    received_at=ensure_utc(ev.event_timestamp),
                )
            )

        if ev.order_id:
            ord_row = orders_map.get(ev.order_id)
            if ord_row is None:
                ord_row = SimulatedOrder(
                    order_id=ev.order_id,
                    trace_id=trace.trace_id,
                    client_order_id=(
                        payload.get("client_order_id")
                        or ev.correlation_info.get("client_order_id")
                    ),
                    instrument=ev.instrument,
                    side=str(payload.get("side") or trace.expected_side).upper(),
                    requested_qty=float(payload.get("qty") or trace.expected_qty),
                    filled_qty=0.0,
                    limit_price=payload.get("limit_price") or payload.get("expected_price"),
                    avg_fill_price=None,
                    status="SUBMITTED",
                    created_at=ensure_utc(ev.event_timestamp),
                )
                orders_map[ev.order_id] = ord_row

            if ev.event_type == "ORDER_FILLED":
                ord_row.filled_qty = float(payload.get("filled_qty") or ord_row.requested_qty)
                ord_row.avg_fill_price = payload.get("avg_price")
                ord_row.status = "FILLED"
            elif ev.event_type == "ORDER_PARTIALLY_FILLED":
                ord_row.filled_qty = float(payload.get("filled_qty") or 0.0)
                ord_row.avg_fill_price = payload.get("avg_price")
                ord_row.status = "PARTIALLY_FILLED"
            elif ev.event_type == "ORDER_REJECTED":
                ord_row.status = "REJECTED"
            elif ev.event_type == "ORDER_CANCELLED":
                ord_row.status = "CANCELLED"

    for ord_row in orders_map.values():
        db.add(ord_row)


def recompute_trace_metrics(db: Session, trace: Trace) -> Trace:
    """Update trace observed quantities, order counts, and overall execution result from events."""
    settings = get_or_create_settings(db)
    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace.trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )

    sync_deliveries_and_orders(db, trace, events)

    submitted_orders: set[str] = set()
    filled_qty = 0.0
    has_auth_fail = False
    has_rate_limit = False
    has_delay = False
    has_partial = False
    has_reject = False
    has_signal_error = False
    has_slippage = False
    duplicate_webhooks = 0
    seen_webhook_hashes: set[str] = set()

    for idx, ev in enumerate(events):
        payload = ev.sanitized_payload or {}
        if ev.event_type == "WEBHOOK_RECEIVED":
            if (ev.payload_hash in seen_webhook_hashes or ev.status == "DUPLICATE") and ev.status != "DEDUPLICATED":
                duplicate_webhooks += 1
            seen_webhook_hashes.add(ev.payload_hash)

        if ev.event_type == "ORDER_SUBMITTED":
            oid = ev.order_id or f"anon_{idx}"
            submitted_orders.add(oid)

        if ev.event_type in {"ORDER_FILLED", "ORDER_PARTIALLY_FILLED"}:
            qty_val = payload.get("filled_qty")
            if qty_val is None:
                qty_val = payload.get("qty")
            if isinstance(qty_val, (int, float)):
                filled_qty += float(qty_val)
            if ev.event_type == "ORDER_PARTIALLY_FILLED":
                has_partial = True

            # Check slippage basis points against settings threshold
            slippage_bps = payload.get("slippage_bps")
            if isinstance(slippage_bps, (int, float)) and abs(float(slippage_bps)) >= settings.slippage_warning_bps:
                has_slippage = True

        if ev.event_type == "AUTH_CHECK" and ev.status in {"ERROR", "FAILED"}:
            has_auth_fail = True
        if ev.event_type == "RATE_LIMIT_CHECK" and ev.status in {"ERROR", "FAILED"}:
            has_rate_limit = True
        if ev.event_type == "PAYLOAD_VALIDATED" and ev.status in {"ERROR", "FAILED"}:
            has_signal_error = True
        if ev.event_type == "ORDER_REJECTED":
            reason = str(payload.get("reason", "")).lower()
            if "rate" in reason or "429" in reason:
                has_rate_limit = True
            elif "auth" in reason or "signature" in reason:
                has_auth_fail = True
            else:
                has_reject = True
        if ev.status == "DELAYED":
            has_delay = True

    trace.observed_order_count = len(submitted_orders)
    trace.observed_qty = round(filled_qty, 6)

    if trace.observed_order_count > trace.expected_order_count or (
        trace.observed_qty > trace.expected_qty and duplicate_webhooks > 0
    ):
        trace.execution_result = "DOUBLE_EXECUTED"
        trace.status = "OPEN_INCIDENT"
    elif has_auth_fail:
        trace.execution_result = "REJECTED_AUTH"
        trace.status = "OPEN_INCIDENT"
    elif has_rate_limit:
        trace.execution_result = "REJECTED_RATE_LIMIT"
        trace.status = "OPEN_INCIDENT"
    elif has_signal_error:
        trace.execution_result = "REJECTED_SIGNAL"
        trace.status = "OPEN_INCIDENT"
    elif has_partial or (0 < trace.observed_qty < trace.expected_qty):
        trace.execution_result = "PARTIAL_FILL"
        trace.status = "OPEN_INCIDENT"
    elif has_reject:
        trace.execution_result = "REJECTED_EXCHANGE"
        trace.status = "OPEN_INCIDENT"
    elif has_slippage:
        trace.execution_result = "UNEXPECTED_SLIPPAGE"
        trace.status = "OPEN_INCIDENT"
    elif has_delay:
        trace.execution_result = "DELAYED_ACK"
        trace.status = "OPEN_INCIDENT"
    elif trace.observed_qty >= trace.expected_qty and trace.observed_order_count >= 1:
        trace.execution_result = "SUCCESS"
        trace.status = "HEALTHY"
    else:
        trace.execution_result = "IN_PROGRESS"
        trace.status = "ACTIVE"

    if events:
        trace.started_at = ensure_utc(events[0].event_timestamp)
        trace.completed_at = ensure_utc(events[-1].event_timestamp)

    db.add(trace)
    db.flush()
    return trace


def ingest_event(db: Session, req: EventIngestRequest) -> tuple[Trace, ExecutionEvent, bool, str]:
    """Ingest a single execution event idempotently and correlate it to a unified trace."""
    if req.event_id:
        existing_ev = (
            db.query(ExecutionEvent).filter(ExecutionEvent.event_id == req.event_id).first()
        )
        if existing_ev:
            existing_trace = (
                db.query(Trace).filter(Trace.trace_id == existing_ev.trace_id).first()
            )
            return existing_trace, existing_ev, True, "Idempotent event_id already recorded"

    sanitized = sanitize_payload(req.payload)
    payload_hash = compute_payload_hash(sanitized)
    event_ts = ensure_utc(req.event_timestamp)

    trace, reason = _find_matching_trace(db, req, payload_hash, event_ts)
    if trace is None:
        trace_id = req.trace_id if req.trace_id else generate_trace_id()
        trace = Trace(
            trace_id=trace_id,
            bot_id=req.bot_id,
            instrument=req.instrument,
            strategy_name=req.strategy_name or "Simulated_TV_Strategy",
            expected_side=(req.expected_side or "BUY").upper(),
            expected_qty=float(req.expected_qty or 1.0),
            observed_qty=0.0,
            expected_order_count=1,
            observed_order_count=0,
            execution_result="IN_PROGRESS",
            status="ACTIVE",
            is_simulated=req.is_simulated_timestamp,
            started_at=event_ts,
        )
        db.add(trace)
        db.flush()

    existing_events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace.trace_id)
        .order_by(ExecutionEvent.sequence_index.asc())
        .all()
    )
    seq = len(existing_events) + 1
    event_id = req.event_id or generate_event_id()

    # Determine branching path automatically if retry/duplicate order arrives
    branch_id = req.branch_id or "main"
    if branch_id == "main":
        if req.status.upper() == "DUPLICATE":
            branch_id = "retry-branch-1"
        elif req.order_id:
            existing_oids = [e.order_id for e in existing_events if e.order_id]
            if existing_oids and req.order_id != existing_oids[0]:
                branch_id = "retry-branch-1"

    ev = ExecutionEvent(
        trace_id=trace.trace_id,
        event_id=event_id,
        event_type=req.event_type,
        sequence_index=seq,
        branch_id=branch_id,
        bot_id=req.bot_id,
        instrument=req.instrument,
        order_id=req.order_id,
        event_timestamp=event_ts,
        timestamp_precision=req.timestamp_precision,
        is_simulated_timestamp=req.is_simulated_timestamp,
        source=req.source,
        payload_hash=payload_hash,
        sanitized_payload=sanitized,
        status=req.status.upper(),
        correlation_info=sanitize_payload(req.correlation_info),
        related_event_ids=req.related_event_ids,
        evidence_summary=req.evidence_summary or f"{req.source}: {req.event_type} ({req.status})",
    )
    db.add(ev)
    db.flush()

    recompute_trace_metrics(db, trace)
    db.commit()
    db.refresh(trace)
    db.refresh(ev)

    ws_manager.broadcast_sync({
        "type": "EVENT_INGESTED",
        "trace_id": trace.trace_id,
        "event_id": ev.event_id,
        "event_type": ev.event_type,
        "instrument": ev.instrument,
        "bot_id": ev.bot_id,
        "status": ev.status,
        "execution_result": trace.execution_result,
        "timestamp": ensure_utc(ev.event_timestamp).isoformat(),
    })

    return trace, ev, False, reason
