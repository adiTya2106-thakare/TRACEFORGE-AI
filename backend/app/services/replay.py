"""Deterministic replay engine, counterfactual simulator, and synthetic L2 order book."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, InvestigationResult, ReplaySession, Trace
from app.schemas import ReplayOut
from app.services.correlation import ensure_utc
from app.services.settings_service import get_or_create_settings


def _build_synthetic_orderbook(trace: Trace) -> dict[str, Any]:
    """Generate a deterministic, clearly labeled synthetic Level-2 order book snapshot."""
    inst = trace.instrument.upper()
    if "BTC" in inst:
        mid = 94250.0
        tick = 10.0
    elif "ETH" in inst:
        mid = 3420.0
        tick = 1.5
    elif "SOL" in inst:
        mid = 198.5
        tick = 0.25
    else:
        mid = 100.0
        tick = 0.5

    is_liquidity_case = trace.execution_result in {"PARTIAL_FILL", "UNEXPECTED_SLIPPAGE"}
    if is_liquidity_case:
        filled_base = trace.observed_qty if trace.observed_qty > 0 else trace.expected_qty * 0.4
        asks = [
            {"price": round(mid + tick * 0.5, 2), "size": round(filled_base * 0.45, 3), "cumulative": round(filled_base * 0.45, 3), "note": "Top-of-book consumed"},
            {"price": round(mid + tick * 2.5, 2), "size": round(max(filled_base * 0.35, 0.1), 3), "cumulative": round(filled_base * 0.80, 3), "note": "Mid-level liquidity"},
            {"price": round(mid + tick * 8.0, 2), "size": round(max(filled_base * 0.4, 0.5), 3), "cumulative": round(filled_base * 1.2, 3), "note": "High-slippage / beyond limit"},
            {"price": round(mid + tick * 14.0, 2), "size": 3.5, "cumulative": round(filled_base * 1.2 + 3.5, 3), "note": "Deep resting ask"},
        ]
        bids = [
            {"price": round(mid - tick * 0.5, 2), "size": 1.1, "cumulative": 1.1},
            {"price": round(mid - tick * 2.0, 2), "size": 2.4, "cumulative": 3.5},
            {"price": round(mid - tick * 4.5, 2), "size": 4.8, "cumulative": 8.3},
        ]
    else:
        asks = [
            {"price": round(mid + tick * 0.5, 2), "size": 3.2, "cumulative": 3.2},
            {"price": round(mid + tick * 1.5, 2), "size": 5.5, "cumulative": 8.7},
            {"price": round(mid + tick * 3.0, 2), "size": 9.0, "cumulative": 17.7},
            {"price": round(mid + tick * 5.0, 2), "size": 14.2, "cumulative": 31.9},
        ]
        bids = [
            {"price": round(mid - tick * 0.5, 2), "size": 3.8, "cumulative": 3.8},
            {"price": round(mid - tick * 1.5, 2), "size": 6.1, "cumulative": 9.9},
            {"price": round(mid - tick * 3.0, 2), "size": 10.4, "cumulative": 20.3},
            {"price": round(mid - tick * 5.0, 2), "size": 15.0, "cumulative": 35.3},
        ]

    spread = round(asks[0]["price"] - bids[0]["price"], 2)
    return {
        "is_simulated": True,
        "label": "SIMULATED L2 ORDER BOOK SNAPSHOT (Synthetic Market Fixture — Not Live Exchange Depth)",
        "instrument": trace.instrument,
        "reference_mid_price": mid,
        "spread": spread,
        "liquidity_regime": "THIN_TOP_OF_BOOK" if is_liquidity_case else "NORMAL_SYNTHETIC_DEPTH",
        "bids": bids,
        "asks": asks,
    }


def _serialize_event_for_replay(ev: ExecutionEvent, idx: int) -> dict[str, Any]:
    return {
        "step": idx + 1,
        "event_id": ev.event_id,
        "event_type": ev.event_type,
        "branch_id": ev.branch_id or "main",
        "source": ev.source,
        "status": ev.status,
        "order_id": ev.order_id,
        "timestamp": ensure_utc(ev.event_timestamp).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
        "is_simulated_timestamp": ev.is_simulated_timestamp,
        "payload_hash": ev.payload_hash,
        "sanitized_payload": ev.sanitized_payload or {},
        "evidence_summary": ev.evidence_summary,
        "record_category": "OBSERVED / SIMULATED RECORDED EVENT",
    }


def _build_counterfactual(
    trace: Trace,
    events: list[ExecutionEvent],
    fault_domain: str,
    idempotency_window_sec: int,
) -> tuple[str, str, list[dict[str, Any]], dict[str, Any], list[str], list[str]]:
    original = [_serialize_event_for_replay(ev, i) for i, ev in enumerate(events)]
    assumptions = [
        "All replay calculations are deterministic given identical stored events and policy parameters.",
        "Synthetic L2 order-book snapshots are fixed local fixtures representing depth regimes.",
    ]
    limitations = [
        "Counterfactual sequences illustrate modeled policy outcomes and are NOT historical exchange facts.",
        "Exchange queue priority, partial cancel races, and live market impact cannot be replicated locally.",
    ]

    if fault_domain == "DUPLICATE_EXECUTION" or trace.execution_result == "DOUBLE_EXECUTED":
        title = f"Counterfactual: {idempotency_window_sec}s Idempotency Policy Enabled"
        description = (
            f"SIMULATED COUNTERFACTUAL: With deterministic idempotency keyed on SHA-256 payload digest + signal_id "
            f"within a {idempotency_window_sec}-second deduplication window, the retried webhook is rejected before placing a second order."
        )
        assumptions.append(
            f"Assumes client retries carry equivalent canonical payload within {idempotency_window_sec}s of attempt #1."
        )
        seen_hashes: set[str] = set()
        suppressed_order_ids: set[str] = set()
        cf_events: list[dict[str, Any]] = []
        step = 1
        for ev in events:
            item = _serialize_event_for_replay(ev, step - 1)
            item["record_category"] = "SIMULATED COUNTERFACTUAL"
            if ev.event_type == "WEBHOOK_RECEIVED":
                if ev.payload_hash in seen_hashes or ev.status == "DUPLICATE":
                    item["status"] = "DEDUPLICATED"
                    item["event_type"] = "WEBHOOK_DEDUPLICATED"
                    item["evidence_summary"] = (
                        f"Counterfactual: Idempotency guard matched SHA-256 {ev.payload_hash[:12]}... "
                        "and returned HTTP 200 OK (already processed) without submitting a second order."
                    )
                    cf_events.append(item)
                    step += 1
                    continue
                seen_hashes.add(ev.payload_hash)

            if ev.event_type in {"BOT_DECISION", "AUTH_CHECK", "RATE_LIMIT_CHECK", "ORDER_SUBMITTED", "EXCHANGE_ACK", "ORDER_FILLED"}:
                if ev.order_id and ev.order_id not in suppressed_order_ids:
                    existing_oids = {c.get("order_id") for c in cf_events if c.get("order_id")}
                    if existing_oids and ev.order_id not in existing_oids:
                        suppressed_order_ids.add(ev.order_id)
                        continue
                elif ev.order_id in suppressed_order_ids:
                    continue
                elif any(c["event_type"] == "WEBHOOK_DEDUPLICATED" for c in cf_events) and ev.event_type in {
                    "BOT_DECISION", "AUTH_CHECK", "RATE_LIMIT_CHECK"
                }:
                    continue

            item["step"] = step
            cf_events.append(item)
            step += 1

        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.expected_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": 1,
            "prevented_excess_exposure": round(max(trace.observed_qty - trace.expected_qty, 0.0), 6),
        }
        return title, description, cf_events, comparison, assumptions, limitations

    if fault_domain == "SLIPPAGE" or trace.execution_result == "UNEXPECTED_SLIPPAGE":
        title = "Counterfactual: Price-Capped IOC Limit / Sliced Execution"
        description = (
            "SIMULATED COUNTERFACTUAL: Replacing an unrestricted market order with a 15 bps price-capped limit or "
            "2-slice TWAP protects execution price inside synthetic top-of-book depth."
        )
        cf_events = []
        for item in original:
            clone = dict(item)
            clone["record_category"] = "SIMULATED COUNTERFACTUAL"
            if clone["event_type"] == "ORDER_FILLED":
                clone["evidence_summary"] = (
                    f"Counterfactual: Limit cap prevented adverse sweep; simulated fill held within 12 bps of benchmark."
                )
                clone["status"] = "SUCCESS"
            cf_events.append(clone)
        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.expected_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": 1,
            "prevented_excess_exposure": 0.0,
        }
        return title, description, cf_events, comparison, assumptions, limitations

    if fault_domain == "AUTH" or trace.execution_result == "REJECTED_AUTH":
        title = "Counterfactual: Synchronized NTP Timestamp & Valid Credential Window"
        description = (
            "SIMULATED COUNTERFACTUAL: With synchronized clock offset (<500ms) and valid signing state, "
            "AUTH_CHECK passes and the single intended order proceeds to fill."
        )
        cf_events = []
        for item in original:
            clone = dict(item)
            clone["record_category"] = "SIMULATED COUNTERFACTUAL"
            if clone["event_type"] == "AUTH_CHECK":
                clone["status"] = "SUCCESS"
                clone["evidence_summary"] = "Counterfactual: Valid HMAC timestamp within 500ms skew."
            cf_events.append(clone)
        cf_events.append({
            "step": len(cf_events) + 1,
            "event_id": f"cf_sub_{trace.trace_id[-6:]}",
            "event_type": "ORDER_SUBMITTED",
            "branch_id": "main",
            "source": "AlgoBot",
            "status": "SUCCESS",
            "order_id": "ord_cf_sim_01",
            "timestamp": original[-1]["timestamp"] if original else "",
            "is_simulated_timestamp": True,
            "payload_hash": original[-1]["payload_hash"] if original else "",
            "sanitized_payload": {"side": trace.expected_side, "qty": trace.expected_qty, "instrument": trace.instrument},
            "evidence_summary": f"Counterfactual: Submitted {trace.expected_side} {trace.expected_qty:g} {trace.instrument}.",
            "record_category": "SIMULATED COUNTERFACTUAL",
        })
        cf_events.append({
            "step": len(cf_events) + 1,
            "event_id": f"cf_fill_{trace.trace_id[-6:]}",
            "event_type": "ORDER_FILLED",
            "branch_id": "main",
            "source": "DeltaExchangeSim",
            "status": "SUCCESS",
            "order_id": "ord_cf_sim_01",
            "timestamp": original[-1]["timestamp"] if original else "",
            "is_simulated_timestamp": True,
            "payload_hash": original[-1]["payload_hash"] if original else "",
            "sanitized_payload": {"filled_qty": trace.expected_qty, "instrument": trace.instrument},
            "evidence_summary": f"Counterfactual: Filled {trace.expected_qty:g} {trace.instrument}.",
            "record_category": "SIMULATED COUNTERFACTUAL",
        })
        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.expected_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": 1,
            "prevented_excess_exposure": 0.0,
        }
        return title, description, cf_events, comparison, assumptions, limitations

    if fault_domain == "EXCHANGE" or trace.execution_result == "REJECTED_RATE_LIMIT":
        title = "Counterfactual: Token-Bucket Pacing & Exponential Backoff"
        description = (
            "SIMULATED COUNTERFACTUAL: With client-side request pacing keeping traffic under exchange quotas, "
            "RATE_LIMIT_CHECK passes without HTTP 429 rejection."
        )
        cf_events = []
        for item in original:
            clone = dict(item)
            clone["record_category"] = "SIMULATED COUNTERFACTUAL"
            if clone["event_type"] == "RATE_LIMIT_CHECK":
                clone["status"] = "SUCCESS"
                clone["evidence_summary"] = "Counterfactual: Request paced within token-bucket quota."
            elif clone["event_type"] == "ORDER_REJECTED":
                clone["event_type"] = "ORDER_FILLED"
                clone["status"] = "SUCCESS"
                clone["evidence_summary"] = f"Counterfactual: Filled {trace.expected_qty:g} {trace.instrument}."
            cf_events.append(clone)
        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.expected_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": 1,
            "prevented_excess_exposure": 0.0,
        }
        return title, description, cf_events, comparison, assumptions, limitations

    if fault_domain == "LIQUIDITY" or trace.execution_result == "PARTIAL_FILL":
        title = "Counterfactual: TWAP Split / Wider Slippage Tolerance"
        description = (
            "SIMULATED COUNTERFACTUAL: Splitting the order across two synthetic slices or widening slippage tolerance "
            "absorbs deeper ask levels to complete the full expected quantity."
        )
        cf_events = []
        for item in original:
            clone = dict(item)
            clone["record_category"] = "SIMULATED COUNTERFACTUAL"
            if clone["event_type"] == "ORDER_PARTIALLY_FILLED":
                clone["event_type"] = "ORDER_FILLED"
                clone["status"] = "SUCCESS"
                clone["evidence_summary"] = (
                    f"Counterfactual: Sliced execution filled full {trace.expected_qty:g} {trace.instrument} across book levels."
                )
            cf_events.append(clone)
        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.expected_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": 1,
            "prevented_excess_exposure": 0.0,
        }
        return title, description, cf_events, comparison, assumptions, limitations

    if fault_domain == "NETWORK" or trace.execution_result == "DELAYED_ACK":
        title = "Counterfactual: Low-Latency Gateway Route (<150ms RTT)"
        description = (
            "SIMULATED COUNTERFACTUAL: Under nominal gateway latency (<150ms), EXCHANGE_ACK arrives before client timeout threshold."
        )
        cf_events = []
        for item in original:
            clone = dict(item)
            clone["record_category"] = "SIMULATED COUNTERFACTUAL"
            if clone["status"] == "DELAYED":
                clone["status"] = "SUCCESS"
                clone["evidence_summary"] = "Counterfactual: Acknowledgement returned within 120ms RTT."
            cf_events.append(clone)
        comparison = {
            "expected_qty": trace.expected_qty,
            "observed_qty": trace.observed_qty,
            "counterfactual_qty": trace.observed_qty,
            "expected_orders": trace.expected_order_count,
            "observed_orders": trace.observed_order_count,
            "counterfactual_orders": trace.observed_order_count,
            "prevented_excess_exposure": 0.0,
        }
        return title, description, cf_events, comparison, assumptions, limitations

    title = "Baseline Verification (No Counterfactual Divergence Needed)"
    description = (
        "SIMULATED COUNTERFACTUAL: Execution already matched expected intent; replay verifies deterministic ordering."
    )
    cf_events = [dict(item, record_category="SIMULATED COUNTERFACTUAL") for item in original]
    comparison = {
        "expected_qty": trace.expected_qty,
        "observed_qty": trace.observed_qty,
        "counterfactual_qty": trace.observed_qty,
        "expected_orders": trace.expected_order_count,
        "observed_orders": trace.observed_order_count,
        "counterfactual_orders": trace.observed_order_count,
        "prevented_excess_exposure": 0.0,
    }
    return title, description, cf_events, comparison, assumptions, limitations


def get_or_create_replay(db: Session, trace_id: str) -> Optional[ReplayOut]:
    """Load or build deterministic replay session for a trace."""
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        return None

    settings = get_or_create_settings(db)
    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )
    inv = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )
    fault_domain = inv.fault_domain if inv else "UNKNOWN"

    original = [_serialize_event_for_replay(ev, i) for i, ev in enumerate(events)]
    cf_title, cf_desc, cf_events, comparison, assumptions, limitations = _build_counterfactual(
        trace, events, fault_domain, settings.idempotency_window_sec
    )
    orderbook = _build_synthetic_orderbook(trace)

    session = db.query(ReplaySession).filter(ReplaySession.trace_id == trace_id).first()
    if session is None:
        session = ReplaySession(
            session_id=f"rpl_{uuid.uuid4().hex[:10]}",
            trace_id=trace.trace_id,
            counterfactual_title=cf_title,
            counterfactual_description=cf_desc,
            original_events_snapshot=original,
            counterfactual_events=cf_events,
            simulated_orderbook=orderbook,
            outcome_comparison=comparison,
        )
        db.add(session)
    else:
        session.counterfactual_title = cf_title
        session.counterfactual_description = cf_desc
        session.original_events_snapshot = original
        session.counterfactual_events = cf_events
        session.simulated_orderbook = orderbook
        session.outcome_comparison = comparison
        db.add(session)

    db.commit()
    db.refresh(session)

    return ReplayOut(
        session_id=session.session_id,
        trace_id=trace.trace_id,
        instrument=trace.instrument,
        bot_id=trace.bot_id,
        execution_result=trace.execution_result,
        counterfactual_title=session.counterfactual_title,
        counterfactual_description=session.counterfactual_description,
        original_events=session.original_events_snapshot,
        counterfactual_events=session.counterfactual_events,
        simulated_orderbook=session.simulated_orderbook,
        outcome_comparison=session.outcome_comparison,
        assumptions=assumptions,
        limitations=limitations,
        disclaimer=(
            "Counterfactual sequences and order-book depths are deterministic simulated comparisons — "
            "never presented as actual historical exchange events."
        ),
    )
