"""Recurring execution pattern intelligence aggregator."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, Incident, PatternRecord, Trace
from app.schemas import PatternIntelligenceOut, PatternOut
from app.services.correlation import ensure_utc
from app.services.settings_service import get_or_create_settings


PATTERN_CATALOG = {
    "REPEATED_WEBHOOK_RETRY": {
        "title": "Repeated Webhook Retries",
        "severity": "CRITICAL",
        "description": "Multiple equivalent webhook deliveries arrived for the same trading signal due to upstream timeout/retry behaviour.",
        "recommendation": "Advisory: Enforce deterministic idempotency keys using SHA-256 canonical payload hash + signal_id (human approval required).",
    },
    "DUPLICATE_ORDER_SUBMISSION": {
        "title": "Duplicate Order Submissions",
        "severity": "CRITICAL",
        "description": "More than one order was submitted to the simulated exchange for a single expected trade intent.",
        "recommendation": "Advisory: Gate order submission with an in-flight client_order_id lock and deduplication window.",
    },
    "AUTH_FAILURE": {
        "title": "Authentication & Signature Failures",
        "severity": "HIGH",
        "description": "Execution halted during AUTH_CHECK due to expired HMAC timestamps or invalid credential state.",
        "recommendation": "Advisory: Add NTP clock-skew monitoring and pre-flight credential health checks.",
    },
    "RATE_LIMIT_REJECTION": {
        "title": "API Rate-Limit Rejections (HTTP 429)",
        "severity": "HIGH",
        "description": "Burst requests exceeded simulated API quotas, resulting in blocked order submissions.",
        "recommendation": "Advisory: Implement token-bucket request pacing and jittered exponential backoff.",
    },
    "DELAYED_ACK": {
        "title": "Delayed Exchange Acknowledgements",
        "severity": "MEDIUM",
        "description": "Exchange or webhook acknowledgements experienced elevated latency, creating retry risk.",
        "recommendation": "Advisory: Reconcile order state via WebSocket before permitting any HTTP retry.",
    },
    "PARTIAL_FILL": {
        "title": "Partial Fill / Liquidity Shortfalls",
        "severity": "MEDIUM",
        "description": "Orders filled below intended quantity due to thin top-of-book depth or tight slippage guards.",
        "recommendation": "Advisory: Review order sizing vs top-of-book depth and evaluate sliced execution.",
    },
    "UNEXPECTED_SLIPPAGE": {
        "title": "Unexpected Execution Slippage",
        "severity": "HIGH",
        "description": "Market orders filled with adverse price slippage exceeding configured basis-point tolerance.",
        "recommendation": "Advisory: Replace open market orders with price-capped IOC limits or sliced execution.",
    },
}


def compute_pattern_intelligence(db: Session) -> PatternIntelligenceOut:
    """Aggregate real stored traces, events, and incidents into pattern records without inventing trends."""
    settings = get_or_create_settings(db)
    traces = db.query(Trace).all()
    incidents = db.query(Incident).all()
    events = db.query(ExecutionEvent).all()

    events_by_trace: dict[str, list[ExecutionEvent]] = defaultdict(list)
    for ev in events:
        events_by_trace[ev.trace_id].append(ev)

    pattern_hits: dict[str, set[str]] = defaultdict(set)
    pattern_bots: dict[str, set[str]] = defaultdict(set)
    pattern_times: dict[str, list[datetime]] = defaultdict(list)

    for trace in traces:
        evs = events_by_trace.get(trace.trace_id, [])
        wh_hashes: set[str] = set()
        has_dup_wh = False
        has_delay = False
        has_slippage = False
        trace_ts = ensure_utc(trace.started_at)

        for ev in evs:
            payload = ev.sanitized_payload or {}
            if ev.event_type == "WEBHOOK_RECEIVED":
                if (ev.payload_hash in wh_hashes or ev.status == "DUPLICATE") and ev.status != "DEDUPLICATED":
                    has_dup_wh = True
                wh_hashes.add(ev.payload_hash)
            if ev.status == "DELAYED":
                has_delay = True
            if ev.event_type == "AUTH_CHECK" and ev.status in {"ERROR", "FAILED"}:
                pattern_hits["AUTH_FAILURE"].add(trace.trace_id)
                pattern_bots["AUTH_FAILURE"].add(trace.bot_id)
                pattern_times["AUTH_FAILURE"].append(trace_ts)
            if (ev.event_type == "RATE_LIMIT_CHECK" and ev.status in {"ERROR", "FAILED"}) or (
                ev.event_type == "ORDER_REJECTED"
                and any(k in str(payload.get("reason", "")).lower() for k in ("rate", "429"))
            ):
                pattern_hits["RATE_LIMIT_REJECTION"].add(trace.trace_id)
                pattern_bots["RATE_LIMIT_REJECTION"].add(trace.bot_id)
                pattern_times["RATE_LIMIT_REJECTION"].append(trace_ts)
            if ev.event_type == "ORDER_PARTIALLY_FILLED":
                pattern_hits["PARTIAL_FILL"].add(trace.trace_id)
                pattern_bots["PARTIAL_FILL"].add(trace.bot_id)
                pattern_times["PARTIAL_FILL"].append(trace_ts)
            if ev.event_type == "ORDER_FILLED" and isinstance(payload.get("slippage_bps"), (int, float)):
                if abs(float(payload["slippage_bps"])) >= settings.slippage_warning_bps:
                    has_slippage = True

        if has_dup_wh:
            pattern_hits["REPEATED_WEBHOOK_RETRY"].add(trace.trace_id)
            pattern_bots["REPEATED_WEBHOOK_RETRY"].add(trace.bot_id)
            pattern_times["REPEATED_WEBHOOK_RETRY"].append(trace_ts)
        if trace.observed_order_count > trace.expected_order_count or trace.execution_result == "DOUBLE_EXECUTED":
            pattern_hits["DUPLICATE_ORDER_SUBMISSION"].add(trace.trace_id)
            pattern_bots["DUPLICATE_ORDER_SUBMISSION"].add(trace.bot_id)
            pattern_times["DUPLICATE_ORDER_SUBMISSION"].append(trace_ts)
        if has_delay or trace.execution_result == "DELAYED_ACK":
            pattern_hits["DELAYED_ACK"].add(trace.trace_id)
            pattern_bots["DELAYED_ACK"].add(trace.bot_id)
            pattern_times["DELAYED_ACK"].append(trace_ts)
        if has_slippage or trace.execution_result == "UNEXPECTED_SLIPPAGE":
            pattern_hits["UNEXPECTED_SLIPPAGE"].add(trace.trace_id)
            pattern_bots["UNEXPECTED_SLIPPAGE"].add(trace.bot_id)
            pattern_times["UNEXPECTED_SLIPPAGE"].append(trace_ts)

    db.query(PatternRecord).delete()
    stored_patterns: list[PatternRecord] = []
    for ptype, trace_ids in pattern_hits.items():
        if not trace_ids:
            continue
        meta = PATTERN_CATALOG[ptype]
        count = len(trace_ids)
        times = sorted(pattern_times[ptype])
        evidence_note = (
            f"Observed across {count} stored trace(s)."
            if count >= 2
            else "Single occurrence observed so far — insufficient sample size to declare a statistically recurring trend."
        )
        rec = PatternRecord(
            pattern_id=f"pat_{ptype.lower()}_{uuid.uuid4().hex[:6]}",
            pattern_type=ptype,
            title=meta["title"],
            description=meta["description"],
            affected_trace_count=count,
            affected_trace_ids=sorted(trace_ids),
            affected_bot_ids=sorted(pattern_bots[ptype]),
            severity=meta["severity"],
            recommendation=meta["recommendation"],
            evidence_note=evidence_note,
            first_observed_at=times[0] if times else None,
            most_recent_at=times[-1] if times else None,
        )
        db.add(rec)
        stored_patterns.append(rec)

    db.commit()
    for rec in stored_patterns:
        db.refresh(rec)

    stored_patterns.sort(key=lambda r: r.affected_trace_count, reverse=True)

    cat_counts_map: dict[str, int] = defaultdict(int)
    for inc in incidents:
        cat_counts_map[inc.category] += 1
    category_counts = [
        {"category": k, "count": v}
        for k, v in sorted(cat_counts_map.items(), key=lambda x: x[1], reverse=True)
    ]

    hour_buckets: dict[str, int] = defaultdict(int)
    for inc in incidents:
        bucket = ensure_utc(inc.detected_at).strftime("%Y-%m-%d %H:00")
        hour_buckets[bucket] += 1
    time_distribution = [
        {"bucket": k, "incidents": v}
        for k, v in sorted(hour_buckets.items())
    ]

    bot_map: dict[str, dict[str, Any]] = defaultdict(lambda: {"bot_id": "", "traces": 0, "incidents": 0})
    for t in traces:
        bot_map[t.bot_id]["bot_id"] = t.bot_id
        bot_map[t.bot_id]["traces"] += 1
    for inc in incidents:
        bot_map[inc.bot_id]["bot_id"] = inc.bot_id
        bot_map[inc.bot_id]["incidents"] += 1
    bot_breakdown = sorted(bot_map.values(), key=lambda b: b["incidents"], reverse=True)

    total_traces = len(traces)
    if total_traces == 0:
        adequacy_note = "No traces stored yet. Load demo scenarios or ingest events to evaluate execution patterns."
    elif total_traces < 5:
        adequacy_note = (
            f"Small dataset ({total_traces} traces): counts reflect exact stored occurrences; "
            "avoid extrapolating long-term statistical frequency until more traces are collected."
        )
    else:
        adequacy_note = (
            f"Analyzed {total_traces} stored traces and {len(incidents)} incident(s). "
            "Patterns with >=2 affected traces indicate verified recurring behaviour in the current dataset."
        )

    return PatternIntelligenceOut(
        total_traces_analyzed=total_traces,
        total_incidents_analyzed=len(incidents),
        dataset_adequacy_note=adequacy_note,
        category_counts=category_counts,
        time_distribution=time_distribution,
        bot_breakdown=bot_breakdown,
        patterns=[PatternOut.model_validate(p) for p in stored_patterns],
    )
