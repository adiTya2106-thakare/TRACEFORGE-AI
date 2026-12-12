"""Chronological execution timeline reconstruction, branching paths, and anomaly detection."""

from __future__ import annotations

from datetime import timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, Trace
from app.schemas import TimelineEventNode, TimelineOut, TimelineWarning
from app.services.correlation import ensure_utc
from app.services.settings_service import get_or_create_settings


EXPECTED_LIFECYCLE_CORE = [
    "SIGNAL_RECEIVED",
    "WEBHOOK_RECEIVED",
    "AUTH_CHECK",
    "RATE_LIMIT_CHECK",
    "ORDER_SUBMITTED",
]


def build_timeline(db: Session, trace_id: str) -> Optional[TimelineOut]:
    """Reconstruct chronological timeline with branching support without fabricating missing data."""
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        return None

    settings = get_or_create_settings(db)
    latency_threshold_ms = float(settings.latency_warning_threshold_ms)

    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )

    warnings: list[TimelineWarning] = []
    if not events:
        return TimelineOut(
            trace_id=trace.trace_id,
            instrument=trace.instrument,
            bot_id=trace.bot_id,
            execution_result=trace.execution_result,
            total_events=0,
            total_duration_ms=0.0,
            has_branching=False,
            branches=["main"],
            first_deviation_event_id=None,
            warnings=[
                TimelineWarning(
                    code="EMPTY_TRACE",
                    severity="WARNING",
                    message="No execution events have been recorded for this trace yet.",
                )
            ],
            events=[],
        )

    seq_ordered = sorted(events, key=lambda e: e.sequence_index)
    for idx in range(1, len(seq_ordered)):
        prev_ev = seq_ordered[idx - 1]
        curr_ev = seq_ordered[idx]
        if ensure_utc(curr_ev.event_timestamp) < ensure_utc(prev_ev.event_timestamp):
            warnings.append(
                TimelineWarning(
                    code="OUT_OF_ORDER_TIMESTAMP",
                    severity="WARNING",
                    message=(
                        f"Timestamp conflict: {curr_ev.event_type} ({curr_ev.event_id}) "
                        f"has an earlier timestamp than ingestion predecessor {prev_ev.event_type} ({prev_ev.event_id}). "
                        "Preserved stored timestamps without inventing order."
                    ),
                    affected_event_ids=[prev_ev.event_id, curr_ev.event_id],
                )
            )

    event_types_present = {e.event_type for e in events}
    if "ORDER_SUBMITTED" in event_types_present:
        for required_stage in EXPECTED_LIFECYCLE_CORE:
            if required_stage not in event_types_present:
                warnings.append(
                    TimelineWarning(
                        code="MISSING_EXPECTED_EVENT",
                        severity="WARNING",
                        message=(
                            f"Expected lifecycle stage '{required_stage}' was not recorded before/around order submission."
                        ),
                    )
                )

    if "ORDER_SUBMITTED" in event_types_present and not any(
        t in event_types_present
        for t in ("ORDER_FILLED", "ORDER_PARTIALLY_FILLED", "ORDER_REJECTED", "ORDER_CANCELLED")
    ):
        warnings.append(
            TimelineWarning(
                code="MISSING_TERMINAL_OUTCOME",
                severity="WARNING",
                message="Order was submitted, but no terminal fill, rejection, or cancellation event was recorded.",
            )
        )

    nodes: list[TimelineEventNode] = []
    seen_webhook_hashes: dict[str, str] = {}
    first_order_id: Optional[str] = None
    submitted_count = 0
    first_deviation_id: Optional[str] = None
    start_ts = ensure_utc(events[0].event_timestamp)
    prev_ts = start_ts
    branches_seen: list[str] = []

    for idx, ev in enumerate(events):
        curr_ts = ensure_utc(ev.event_timestamp)
        elapsed_prev = 0.0 if idx == 0 else round((curr_ts - prev_ts).total_seconds() * 1000.0, 2)
        elapsed_start = round((curr_ts - start_ts).total_seconds() * 1000.0, 2)
        if ev.order_id and first_order_id is None:
            first_order_id = ev.order_id

        branch = ev.branch_id or "main"
        if branch == "main":
            if ev.status in {"DUPLICATE", "DEDUPLICATED"}:
                branch = "retry-branch-1"
            elif ev.order_id and first_order_id and ev.order_id != first_order_id:
                branch = "retry-branch-1"
        if branch not in branches_seen:
            branches_seen.append(branch)

        if idx > 0 and elapsed_prev >= latency_threshold_ms:
            warnings.append(
                TimelineWarning(
                    code="ELEVATED_LATENCY_GAP",
                    severity="WARNING",
                    message=(
                        f"Time gap of {elapsed_prev:.0f} ms observed between "
                        f"{events[idx - 1].event_type} and {ev.event_type} "
                        f"(threshold: {latency_threshold_ms:.0f} ms)."
                    ),
                    affected_event_ids=[events[idx - 1].event_id, ev.event_id],
                )
            )

        is_deviation = False
        deviation_reason: Optional[str] = None
        payload = ev.sanitized_payload or {}

        if ev.event_type == "WEBHOOK_RECEIVED":
            if ev.status == "DEDUPLICATED":
                deviation_reason = "Duplicate webhook intercepted and suppressed by idempotency guard."
            elif ev.payload_hash in seen_webhook_hashes or ev.status == "DUPLICATE":
                is_deviation = True
                deviation_reason = (
                    f"Duplicate webhook received with matching SHA-256 hash ({ev.payload_hash[:12]}...)"
                )
            else:
                seen_webhook_hashes[ev.payload_hash] = ev.event_id
        elif ev.event_type == "ORDER_SUBMITTED":
            submitted_count += 1
            if submitted_count > trace.expected_order_count:
                is_deviation = True
                deviation_reason = (
                    f"Order submission #{submitted_count} exceeds expected order count ({trace.expected_order_count})."
                )
        elif ev.status in {"ERROR", "FAILED", "DELAYED", "DUPLICATE"}:
            is_deviation = True
            deviation_reason = f"Event recorded abnormal status '{ev.status}': {ev.evidence_summary}"
        elif ev.event_type == "ORDER_PARTIALLY_FILLED":
            is_deviation = True
            deviation_reason = "Partial fill left expected order quantity incomplete."
        elif ev.event_type == "ORDER_FILLED" and isinstance(payload.get("slippage_bps"), (int, float)):
            if abs(float(payload["slippage_bps"])) >= settings.slippage_warning_bps:
                is_deviation = True
                deviation_reason = (
                    f"Fill price deviated by {payload['slippage_bps']} bps from expected benchmark."
                )

        if is_deviation and first_deviation_id is None:
            first_deviation_id = ev.event_id

        nodes.append(
            TimelineEventNode(
                event_id=ev.event_id,
                event_type=ev.event_type,
                sequence_index=ev.sequence_index,
                branch_id=branch,
                source=ev.source,
                status=ev.status,
                event_timestamp=curr_ts,
                utc_display=curr_ts.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3] + " UTC",
                timestamp_precision=ev.timestamp_precision,
                is_simulated_timestamp=ev.is_simulated_timestamp,
                elapsed_from_prev_ms=elapsed_prev,
                elapsed_from_start_ms=elapsed_start,
                order_id=ev.order_id,
                payload_hash=ev.payload_hash,
                sanitized_payload=payload,
                correlation_info=ev.correlation_info or {},
                related_event_ids=ev.related_event_ids or [],
                evidence_summary=ev.evidence_summary,
                is_deviation_point=is_deviation,
                deviation_reason=deviation_reason,
            )
        )
        prev_ts = curr_ts

    total_duration = round((ensure_utc(events[-1].event_timestamp) - start_ts).total_seconds() * 1000.0, 2)

    return TimelineOut(
        trace_id=trace.trace_id,
        instrument=trace.instrument,
        bot_id=trace.bot_id,
        execution_result=trace.execution_result,
        total_events=len(nodes),
        total_duration_ms=total_duration,
        has_branching=len(branches_seen) > 1,
        branches=branches_seen or ["main"],
        first_deviation_event_id=first_deviation_id,
        warnings=warnings,
        events=nodes,
    )
