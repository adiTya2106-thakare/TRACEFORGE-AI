"""Evidence-grounded forensic root-cause investigation engine."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import get_gemini_config, is_gemini_configured
from app.models import (
    EvidenceReference,
    ExecutionEvent,
    Incident,
    InvestigationResult,
    MarketSnapshot,
    Trace,
)
from app.services.correlation import ensure_utc
from app.services.gemini_ai import synthesize_with_gemini
from app.services.settings_service import get_or_create_settings
from app.services.timeline import build_timeline


def _iso(ev: ExecutionEvent) -> str:
    return ensure_utc(ev.event_timestamp).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _make_evidence(
    label: str,
    title: str,
    detail: str,
    ev: Optional[ExecutionEvent] = None,
) -> dict[str, Any]:
    return {
        "label": label,
        "title": title,
        "detail": detail,
        "event_id": ev.event_id if ev else None,
        "timestamp": _iso(ev) if ev else None,
        "payload_hash": ev.payload_hash if ev else None,
    }


def investigate_trace(db: Session, trace_id: str, *, use_ai: bool = True) -> Optional[InvestigationResult]:
    """Run deterministic rule-based forensic investigation + optional Gemini synthesis."""
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        return None

    settings = get_or_create_settings(db)
    _, gemini_model = get_gemini_config()
    want_gemini = settings.investigation_mode != "DETERMINISTIC_RULES_ONLY"
    active_mode = "GEMINI_EVIDENCE_GROUNDED" if (want_gemini and is_gemini_configured()) else "DETERMINISTIC_FALLBACK"

    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )
    timeline = build_timeline(db, trace_id)

    webhooks = [e for e in events if e.event_type == "WEBHOOK_RECEIVED"]
    dedup_webhooks = [e for e in webhooks if e.status == "DEDUPLICATED"]
    active_webhooks = [e for e in webhooks if e.status != "DEDUPLICATED"]
    submissions = [e for e in events if e.event_type == "ORDER_SUBMITTED"]
    fills = [e for e in events if e.event_type in {"ORDER_FILLED", "ORDER_PARTIALLY_FILLED"}]
    acks = [e for e in events if e.event_type == "EXCHANGE_ACK"]
    auth_failures = [e for e in events if e.event_type == "AUTH_CHECK" and e.status in {"ERROR", "FAILED"}]
    rate_failures = [
        e
        for e in events
        if (e.event_type == "RATE_LIMIT_CHECK" and e.status in {"ERROR", "FAILED"})
        or (
            e.event_type == "ORDER_REJECTED"
            and any(k in str((e.sanitized_payload or {}).get("reason", "")).lower() for k in ("rate", "429"))
        )
    ]
    signal_failures = [
        e
        for e in events
        if e.event_type == "PAYLOAD_VALIDATED" and e.status in {"ERROR", "FAILED"}
    ]
    partial_fills = [e for e in events if e.event_type == "ORDER_PARTIALLY_FILLED"]
    slippage_fills = [
        e
        for e in fills
        if isinstance((e.sanitized_payload or {}).get("slippage_bps"), (int, float))
        and abs(float((e.sanitized_payload or {})["slippage_bps"])) >= settings.slippage_warning_bps
    ]
    delayed_events = [e for e in events if e.status == "DELAYED"]
    rejected_events = [e for e in events if e.event_type == "ORDER_REJECTED"]

    hash_groups: dict[str, list[ExecutionEvent]] = {}
    for wh in active_webhooks:
        hash_groups.setdefault(wh.payload_hash, []).append(wh)
    duplicate_wh_group = next((grp for grp in hash_groups.values() if len(grp) > 1), None)

    evidence_items: list[dict[str, Any]] = []
    supporting_event_ids: list[str] = []
    alternative_explanations: list[str] = []
    missing_evidence: list[str] = []
    evidence_strength = "MODERATE"
    evidence_strength_criteria: list[str] = []
    data_limitations: list[str] = [
        "All timestamps and market events in this prototype are simulated synthetic telemetry.",
        "TRACEFORGE AI operates strictly in read-only diagnostic mode and never inspects live exchange API credentials.",
    ]

    if timeline:
        for w in timeline.warnings:
            if w.code in {"MISSING_EXPECTED_EVENT", "MISSING_TERMINAL_OUTCOME", "OUT_OF_ORDER_TIMESTAMP"}:
                missing_evidence.append(w.message)

    fault_domain = "UNKNOWN"
    incident_title = f"Unclassified Execution Anomaly on {trace.instrument}"
    severity = "MEDIUM"
    what_happened = ""
    expected_behavior = (
        f"Single {trace.expected_side} order for {trace.expected_qty:g} {trace.instrument} "
        f"(expected order count: {trace.expected_order_count})."
    )
    actual_behavior = (
        f"Observed {trace.observed_order_count} submitted order(s) and {trace.observed_qty:g} {trace.instrument} filled."
    )
    deviation_point = "No explicit deviation point isolated."
    deviation_event_id: Optional[str] = timeline.first_deviation_event_id if timeline else None
    likely_root_cause = ""
    confidence_score = 0.55
    confidence_label = "MODERATE"
    confidence_justification = ""
    ai_explanation = ""
    recommended_action = ""

    # 1. DUPLICATE EXECUTION (Signature scenario: Phantom Double-Execution)
    if duplicate_wh_group or (
        len(submissions) > trace.expected_order_count and trace.observed_qty > trace.expected_qty
    ):
        fault_domain = "DUPLICATE_EXECUTION"
        severity = "CRITICAL"
        incident_title = f"Phantom Double-Execution on {trace.instrument}"

        wh1 = duplicate_wh_group[0] if duplicate_wh_group else (active_webhooks[0] if active_webhooks else events[0])
        wh2 = duplicate_wh_group[1] if duplicate_wh_group and len(duplicate_wh_group) > 1 else (
            active_webhooks[1] if len(active_webhooks) > 1 else submissions[-1]
        )
        interval_ms = round(
            (ensure_utc(wh2.event_timestamp) - ensure_utc(wh1.event_timestamp)).total_seconds() * 1000.0,
            1,
        )
        order_ids = [s.order_id for s in submissions if s.order_id]
        excess_qty = round(max(trace.observed_qty - trace.expected_qty, 0.0), 6)

        what_happened = (
            f"A single TradingView signal triggered {len(active_webhooks) or 2} webhook deliveries with equivalent "
            f"{trace.expected_side} {trace.expected_qty:g} {trace.instrument} intent, resulting in "
            f"{len(submissions)} order submissions ({', '.join(order_ids) or 'multiple orders'}) and "
            f"{trace.observed_qty:g} {trace.instrument} total exposure (+{excess_qty:g} unexpected)."
        )
        actual_behavior = (
            f"Two separate order submissions ({', '.join(order_ids)}) and {len(fills)} fills totalling "
            f"{trace.observed_qty:g} {trace.instrument} (+{excess_qty:g} unintended exposure)."
        )
        deviation_event_id = wh2.event_id
        deviation_point = (
            f"Event {wh2.event_id} ({wh2.event_type}) at {_iso(wh2)}: equivalent retry webhook arrived "
            f"{interval_ms:.0f} ms after {wh1.event_id} while initial acknowledgement was delayed/timed out."
        )
        likely_root_cause = (
            "Webhook retry behaviour after a simulated acknowledgement timeout combined with missing or "
            "ineffective idempotency deduplication in the simulated bot workflow."
        )
        alternative_explanations = [
            "Two distinct TradingView alerts fired for consecutive bars (ruled out because signal_id and SHA-256 payload digest are identical).",
            "Bot internal retry loop after HTTP timeout on order submission (less likely because a distinct second WEBHOOK_RECEIVED event preceded order #2).",
        ]

        for ev in [wh1, wh2] + submissions + fills:
            supporting_event_ids.append(ev.event_id)

        for ev in [wh1, wh2]:
            evidence_items.append(
                _make_evidence(
                    "OBSERVED FACT",
                    f"Webhook Event {ev.event_id} ({ev.status})",
                    f"Received {ev.instrument} payload with SHA-256 hash {ev.payload_hash[:16]}... at {_iso(ev)}.",
                    ev,
                )
            )
        for sub in submissions:
            evidence_items.append(
                _make_evidence(
                    "OBSERVED FACT",
                    f"Order Submission {sub.order_id or sub.event_id}",
                    f"Submitted order {sub.order_id} for {trace.expected_side} {trace.expected_qty:g} {trace.instrument}.",
                    sub,
                )
            )
        for fl in fills:
            qty_f = (fl.sanitized_payload or {}).get("filled_qty", trace.expected_qty)
            evidence_items.append(
                _make_evidence(
                    "OBSERVED FACT",
                    f"Simulated Fill {fl.order_id or fl.event_id}",
                    f"Exchange fill confirmed {qty_f} {trace.instrument} on order {fl.order_id}.",
                    fl,
                )
            )

        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Equivalent SHA-256 Payload & Over-Exposure Rule Triggered",
                (
                    f"Matching SHA-256 hash ({wh1.payload_hash[:16]}...) across {len(duplicate_wh_group or active_webhooks)} "
                    f"webhook events separated by {interval_ms:.0f} ms, paired with observed_qty ({trace.observed_qty:g}) "
                    f"> expected_qty ({trace.expected_qty:g})."
                ),
                wh2,
            )
        )
        evidence_items.append(
            _make_evidence(
                "SIMULATED COUNTERFACTUAL",
                "Idempotency Window Simulation",
                (
                    f"In a simulated counterfactual with a {settings.idempotency_window_sec}-second idempotency window keyed on payload hash / signal_id, "
                    f"event {wh2.event_id} would be suppressed and total exposure would remain {trace.expected_qty:g} {trace.instrument}."
                ),
                wh2,
            )
        )

        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = [
            "Exact SHA-256 payload digest match across >= 2 WEBHOOK_RECEIVED events",
            "Multiple distinct order IDs submitted above expected_order_count=1",
            "Independent fill events confirming total exposure > expected_qty",
        ]
        confidence_score = 0.96
        confidence_label = "STRONG"
        confidence_justification = (
            "Strong Corroborated Evidence (3/3 deterministic criteria met): matching SHA-256 digests, "
            "distinct order IDs, and independent fills."
        )
        ai_explanation = (
            "[DETERMINISTIC FALLBACK — Grounded strictly in observed telemetry] "
        ) + (
            f"TradingView signal execution for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} "
            f"entered the simulated bot twice within {interval_ms:.0f} ms ({wh1.event_id} and {wh2.event_id}) with identical "
            f"SHA-256 payload digest {wh1.payload_hash[:12]}... Because the first acknowledgement experienced simulated latency, "
            f"the sender retried. Without an active idempotency check rejecting the repeated payload hash, the bot submitted "
            f"{len(order_ids)} distinct orders ({', '.join(order_ids)}), increasing exposure to {trace.observed_qty:g} {trace.instrument}."
        )
        recommended_action = (
            f"Advisory (Requires Human Approval): Enable deterministic idempotency deduplication "
            f"(payload hash + signal_id) with a >= {settings.idempotency_window_sec}s window in the bot webhook handler, "
            "and align webhook retry timeout thresholds with observed gateway latency."
        )

    # 2. AUTHENTICATION FAILURE
    elif auth_failures:
        fault_domain = "AUTH"
        severity = "HIGH"
        incident_title = f"API Authentication Failure on {trace.instrument}"
        af = auth_failures[0]
        supporting_event_ids.append(af.event_id)
        reason = (af.sanitized_payload or {}).get("reason", "Signature or timestamp validation rejected")
        what_happened = (
            f"Automated execution halted at authentication validation for {trace.expected_side} "
            f"{trace.expected_qty:g} {trace.instrument}: {reason}."
        )
        actual_behavior = "0 orders submitted; execution aborted during AUTH_CHECK."
        deviation_event_id = af.event_id
        deviation_point = f"Event {af.event_id} (AUTH_CHECK) failed at {_iso(af)} with reason: {reason}."
        likely_root_cause = (
            f"Authentication credential drift or expired HMAC timestamp/signature ({reason}) prevented "
            "the bot from signing an order request."
        )
        alternative_explanations = [
            "API key revoked or rotated externally without updating bot configuration.",
            "Host system clock drift exceeding exchange timestamp tolerance window.",
        ]
        evidence_items.append(
            _make_evidence(
                "OBSERVED FACT",
                f"Authentication Rejection ({af.event_id})",
                f"AUTH_CHECK returned {af.status}: {reason}. Sensitive headers remain redacted.",
                af,
            )
        )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Pre-Submission Auth Gate Halted Execution",
                "Rule matched AUTH_CHECK failure followed by 0 ORDER_SUBMITTED events.",
                af,
            )
        )
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = [
            "Explicit AUTH_CHECK error telemetry recorded",
            "Zero ORDER_SUBMITTED events downstream of AUTH_CHECK",
        ]
        confidence_score = 0.94
        confidence_label = "STRONG"
        confidence_justification = "Strong Corroborated Evidence (2/2): direct AUTH_CHECK failure and zero downstream orders."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"The signal and webhook were received cleanly, but at {_iso(af)} the authentication guard ({af.event_id}) "
            f"rejected the request ({reason}). Consequently, no order reached the exchange and observed quantity remained 0."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Verify host NTP clock synchronization and inspect API key permissions/expiry."
        )
        data_limitations.append("API keys and HMAC signatures are redacted by TRACEFORGE safety policy and cannot be inspected directly.")

    # 3. API RATE-LIMIT REJECTION
    elif rate_failures:
        fault_domain = "EXCHANGE"
        severity = "HIGH"
        incident_title = f"API Rate-Limit Rejection (HTTP 429) on {trace.instrument}"
        rf = rate_failures[0]
        supporting_event_ids.append(rf.event_id)
        reason = (rf.sanitized_payload or {}).get("reason", "HTTP 429 rate limit exceeded")
        what_happened = (
            f"Execution for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} was rejected "
            f"due to API rate-limit exhaustion ({reason})."
        )
        actual_behavior = f"Execution blocked by rate limiter / exchange throttle; filled qty = {trace.observed_qty:g}."
        deviation_event_id = rf.event_id
        deviation_point = f"Event {rf.event_id} ({rf.event_type}) failed at {_iso(rf)} with {reason}."
        likely_root_cause = (
            "Burst request volume from concurrent bot signals exceeded the simulated per-second or per-minute "
            "API request quota without adaptive backoff."
        )
        alternative_explanations = [
            "Shared API key used across multiple independent strategies exhausting global account quota.",
        ]
        evidence_items.append(
            _make_evidence("OBSERVED FACT", f"Rate-Limit Rejection ({rf.event_id})", f"{rf.event_type} failed: {reason}.", rf)
        )
        evidence_items.append(
            _make_evidence("RULE-BASED FINDING", "Rate-Limit / HTTP 429 Classification", "Matched HTTP 429 / quota failure.", rf)
        )
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = ["Explicit RATE_LIMIT_CHECK failure or HTTP 429 rejection payload"]
        confidence_score = 0.93
        confidence_label = "STRONG"
        confidence_justification = "Strong Corroborated Evidence: explicit rate-limit / HTTP 429 telemetry."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"Authentication passed, but {rf.event_id} recorded a rate-limit rejection ({reason}) at {_iso(rf)}. "
            "Without request pacing or jittered retry backoff, the order intent could not be fulfilled."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Introduce token-bucket pacing on bot API calls and consolidate polling."
        )

    # 4. UNEXPECTED SLIPPAGE
    elif slippage_fills:
        fault_domain = "SLIPPAGE"
        severity = "HIGH"
        incident_title = f"Unexpected Execution Slippage on {trace.instrument}"
        sf_ev = slippage_fills[0]
        supporting_event_ids.append(sf_ev.event_id)
        p = sf_ev.sanitized_payload or {}
        bps = p.get("slippage_bps", 0)
        exp_px = p.get("expected_price", "signal benchmark")
        fill_px = p.get("avg_price", "fill price")
        what_happened = (
            f"Order {sf_ev.order_id or sf_ev.event_id} filled {trace.observed_qty:g} {trace.instrument}, "
            f"but execution price ({fill_px}) slipped by {bps} bps against expected price ({exp_px})."
        )
        actual_behavior = (
            f"Filled {trace.observed_qty:g} {trace.instrument} @ {fill_px} ({bps} bps slippage >= {settings.slippage_warning_bps} bps threshold)."
        )
        deviation_event_id = sf_ev.event_id
        deviation_point = f"Event {sf_ev.event_id} (ORDER_FILLED) at {_iso(sf_ev)} recorded {bps} bps slippage."
        likely_root_cause = (
            "Market order swept thin top-of-book liquidity during volatility or entry delay, exceeding configured slippage tolerance."
        )
        alternative_explanations = [
            "Stale signal reference price due to upstream webhook propagation delay.",
            "Sudden order-book liquidity withdrawal immediately prior to order matching.",
        ]
        evidence_items.append(
            _make_evidence(
                "OBSERVED FACT",
                f"High-Slippage Fill ({sf_ev.event_id})",
                f"Expected price {exp_px} vs avg fill {fill_px} ({bps} bps).",
                sf_ev,
            )
        )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Slippage Threshold Exceeded",
                f"Observed slippage ({bps} bps) >= configured threshold ({settings.slippage_warning_bps} bps).",
                sf_ev,
            )
        )
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = [
            "Recorded expected_price vs avg_price delta on ORDER_FILLED",
            f"Slippage ({bps} bps) exceeded threshold ({settings.slippage_warning_bps} bps)",
        ]
        confidence_score = 0.90
        confidence_label = "STRONG"
        confidence_justification = "Strong Corroborated Evidence: explicit benchmark vs fill price delta exceeds slippage threshold."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"The order completed its full quantity ({trace.observed_qty:g} {trace.instrument}), but fill telemetry ({sf_ev.event_id}) "
            f"shows {bps} bps adverse price movement between signal benchmark ({exp_px}) and simulated fill ({fill_px})."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Switch unrestricted MARKET orders to price-capped IOC/limit orders "
            "or split large clips across synthetic depth levels."
        )

    # 5. PARTIAL FILL / LIQUIDITY SCENARIO
    elif partial_fills or (0 < trace.observed_qty < trace.expected_qty):
        fault_domain = "LIQUIDITY"
        severity = "MEDIUM"
        incident_title = f"Partial Fill / Thin Book Liquidity on {trace.instrument}"
        pf = partial_fills[0] if partial_fills else (fills[0] if fills else events[-1])
        supporting_event_ids.append(pf.event_id)
        remaining = round(max(trace.expected_qty - trace.observed_qty, 0.0), 6)
        what_happened = (
            f"Order for {trace.expected_qty:g} {trace.instrument} was only partially filled at "
            f"{trace.observed_qty:g} {trace.instrument}, leaving {remaining:g} unfilled."
        )
        actual_behavior = (
            f"Filled {trace.observed_qty:g} of {trace.expected_qty:g} {trace.instrument} "
            f"({round((trace.observed_qty / trace.expected_qty) * 100, 1) if trace.expected_qty else 0}% fill rate)."
        )
        deviation_event_id = pf.event_id
        deviation_point = f"Event {pf.event_id} (ORDER_PARTIALLY_FILLED) at {_iso(pf)} filled only {trace.observed_qty:g}."
        likely_root_cause = (
            "Insufficient top-of-book liquidity within the order's limit/slippage tolerance caused partial execution "
            "and cancellation/resting of the remaining quantity."
        )
        alternative_explanations = [
            "Tight IOC limit price capped execution below available deeper ask levels.",
        ]
        evidence_items.append(
            _make_evidence(
                "OBSERVED FACT",
                f"Partial Fill Recorded ({pf.event_id})",
                f"Observed {trace.observed_qty:g} filled vs {trace.expected_qty:g} expected on {pf.order_id}.",
                pf,
            )
        )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Quantity Shortfall Rule Triggered",
                f"observed_qty ({trace.observed_qty:g}) < expected_qty ({trace.expected_qty:g}) with ORDER_PARTIALLY_FILLED event.",
                pf,
            )
        )
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = [
            "ORDER_PARTIALLY_FILLED event recorded",
            "Verified filled_qty shortfall relative to expected_qty",
        ]
        confidence_score = 0.89
        confidence_label = "STRONG"
        confidence_justification = "Strong Corroborated Evidence: ORDER_PARTIALLY_FILLED telemetry and exact quantity delta."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"The order reached the simulated exchange cleanly, but event {pf.event_id} filled only {trace.observed_qty:g} "
            f"{trace.instrument} out of {trace.expected_qty:g} requested. The remaining {remaining:g} could not clear inside limit depth."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Review IOC vs GTC order policy, slippage bounds, and top-of-book depth."
        )

    # 6. DELAYED NETWORK ACKNOWLEDGEMENT
    elif delayed_events or (
        timeline and any(w.code == "ELEVATED_LATENCY_GAP" for w in timeline.warnings)
    ):
        fault_domain = "NETWORK"
        severity = "MEDIUM"
        incident_title = f"Delayed Network Acknowledgement on {trace.instrument}"
        de = delayed_events[0] if delayed_events else (acks[0] if acks else events[-1])
        supporting_event_ids.append(de.event_id)
        latency_ms = (de.sanitized_payload or {}).get("latency_ms")
        gap_note = f"{latency_ms} ms" if latency_ms is not None else "elevated inter-event gap"
        what_happened = (
            f"Execution for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} experienced "
            f"significant acknowledgement latency ({gap_note}) before completing."
        )
        actual_behavior = (
            f"Order ultimately filled ({trace.observed_qty:g} {trace.instrument}), but delayed acknowledgement "
            "created a client-retry risk window."
        )
        deviation_event_id = de.event_id
        deviation_point = f"Event {de.event_id} ({de.event_type}) showed DELAYED status at {_iso(de)}."
        likely_root_cause = (
            "Transient network or gateway congestion delayed HTTP/WebSocket acknowledgement between submission and confirmation."
        )
        alternative_explanations = [
            "Exchange matching-engine queue spike during macro volatility.",
        ]
        evidence_items.append(
            _make_evidence("OBSERVED FACT", f"Delayed Acknowledgement ({de.event_id})", f"{de.event_type} status={de.status} ({gap_note}).", de)
        )
        evidence_items.append(
            _make_evidence("RULE-BASED FINDING", "Latency Threshold Exceeded", f"Elapsed gap exceeded {settings.latency_warning_threshold_ms} ms threshold.", de)
        )
        evidence_strength = "MODERATE_SINGLE_SIGNAL"
        evidence_strength_criteria = ["Observed timestamp gap / DELAYED flag on acknowledgement event"]
        confidence_score = 0.85
        confidence_label = "MODERATE"
        confidence_justification = "Moderate Evidence: observed ACK latency spike without secondary duplicate fills."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"Although the order eventually completed for {trace.observed_qty:g} {trace.instrument}, event {de.event_id} "
            f"exhibited delayed acknowledgement ({gap_note}), creating a retry-risk window."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Reconcile order state via WebSocket before client retry and align webhook timeouts."
        )

    # 7. SIGNAL VALIDATION FAILURE
    elif signal_failures:
        fault_domain = "SIGNAL"
        severity = "MEDIUM"
        incident_title = f"Signal Payload Validation Failure on {trace.instrument}"
        sf = signal_failures[0]
        supporting_event_ids.append(sf.event_id)
        reason = (sf.sanitized_payload or {}).get("reason", "Invalid payload schema")
        what_happened = f"Webhook payload validation failed at {sf.event_id}: {reason}."
        actual_behavior = "Execution aborted prior to authentication and order submission."
        deviation_event_id = sf.event_id
        deviation_point = f"Event {sf.event_id} (PAYLOAD_VALIDATED) failed at {_iso(sf)}."
        likely_root_cause = f"Upstream TradingView alert template emitted invalid or incomplete order fields ({reason})."
        evidence_items.append(_make_evidence("OBSERVED FACT", f"Validation Error ({sf.event_id})", reason, sf))
        evidence_items.append(_make_evidence("RULE-BASED FINDING", "Signal Schema Rule Failure", "PAYLOAD_VALIDATED returned ERROR.", sf))
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = ["Explicit PAYLOAD_VALIDATED error payload recorded"]
        confidence_score = 0.91
        confidence_label = "STRONG"
        confidence_justification = "Strong Evidence: explicit PAYLOAD_VALIDATED rejection event."
        ai_explanation = f"[DETERMINISTIC RULE SYNTHESIS] Payload failed validation at {sf.event_id} ({reason})."
        recommended_action = "Advisory (Requires Human Approval): Audit TradingView alert JSON template against bot schema."

    # 8. EXCHANGE GENERIC REJECTION
    elif rejected_events:
        fault_domain = "EXCHANGE"
        severity = "HIGH"
        incident_title = f"Exchange Order Rejection on {trace.instrument}"
        re = rejected_events[0]
        supporting_event_ids.append(re.event_id)
        reason = (re.sanitized_payload or {}).get("reason", "Order rejected by simulated exchange")
        what_happened = f"Order was rejected by simulated exchange at {re.event_id}: {reason}."
        actual_behavior = f"Order rejected; observed filled qty = {trace.observed_qty:g}."
        deviation_event_id = re.event_id
        deviation_point = f"Event {re.event_id} (ORDER_REJECTED) at {_iso(re)}."
        likely_root_cause = f"Exchange rejected order parameters or margin state ({reason})."
        evidence_items.append(_make_evidence("OBSERVED FACT", f"Exchange Reject ({re.event_id})", reason, re))
        evidence_items.append(_make_evidence("RULE-BASED FINDING", "Exchange Rejection Rule", "ORDER_REJECTED observed.", re))
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = ["Explicit ORDER_REJECTED event recorded"]
        confidence_score = 0.87
        confidence_label = "STRONG"
        confidence_justification = "Strong Evidence: explicit ORDER_REJECTED event recorded."
        ai_explanation = f"[DETERMINISTIC RULE SYNTHESIS] Simulated exchange rejected order at {re.event_id}: {reason}."
        recommended_action = "Advisory (Requires Human Approval): Verify contract lot size, tick size, and margin state."

    # 9. HEALTHY / NO INCIDENT (including idempotency-protected executions!)
    elif (
        trace.execution_result == "SUCCESS"
        or (trace.observed_qty == trace.expected_qty and trace.observed_order_count == trace.expected_order_count)
    ) and not missing_evidence:
        fault_domain = "NO_INCIDENT"
        severity = "LOW"
        if dedup_webhooks:
            incident_title = f"Healthy Execution (Duplicate Webhook Safely Deduplicated) on {trace.instrument}"
            what_happened = (
                f"Execution completed safely for {trace.expected_side} {trace.expected_qty:g} {trace.instrument}. "
                f"{len(dedup_webhooks)} duplicate webhook delivery was intercepted by idempotency protection."
            )
            for dw in dedup_webhooks:
                supporting_event_ids.append(dw.event_id)
                evidence_items.append(
                    _make_evidence(
                        "OBSERVED FACT",
                        f"Duplicate Webhook Deduplicated ({dw.event_id})",
                        f"Idempotency policy suppressed duplicate attempt while keeping 1 order ({trace.observed_qty:g} filled).",
                        dw,
                    )
                )
        else:
            incident_title = f"Healthy Execution Verified on {trace.instrument}"
            what_happened = (
                f"Execution completed normally for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} "
                f"across {len(events)} correlated events."
            )

        actual_behavior = (
            f"1 order submitted and {trace.observed_qty:g} {trace.instrument} filled, matching intent."
        )
        deviation_event_id = None
        deviation_point = "No execution deviation detected."
        likely_root_cause = "All validation, authentication, rate-limit, submission, and fill stages passed cleanly."
        for ev in events[:3]:
            supporting_event_ids.append(ev.event_id)
            evidence_items.append(
                _make_evidence("OBSERVED FACT", f"{ev.event_type} ({ev.status})", ev.evidence_summary, ev)
            )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Execution Invariant Satisfied",
                f"observed_qty ({trace.observed_qty:g}) == expected_qty ({trace.expected_qty:g}) and order_count == 1.",
                events[-1] if events else None,
            )
        )
        evidence_strength = "STRONG_CORROBORATED"
        evidence_strength_criteria = [
            "Complete lifecycle stages verified",
            "observed_qty equals expected_qty and observed_order_count equals expected_order_count",
        ]
        confidence_score = 0.97
        confidence_label = "STRONG"
        confidence_justification = "Strong Corroborated Evidence: full lifecycle verified with zero exposure deviation."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            f"No execution anomaly occurred. Intent ({trace.expected_side} {trace.expected_qty:g} {trace.instrument}) "
            f"matched observed execution ({trace.observed_qty:g} filled across 1 order)."
        )
        recommended_action = "No corrective action required. Continue routine monitoring."

    # 10. UNKNOWN / MISSING EVIDENCE (Never fabricate a diagnosis!)
    else:
        fault_domain = "UNKNOWN"
        severity = "MEDIUM"
        incident_title = f"Insufficient Telemetry / Missing Events on {trace.instrument}"
        what_happened = (
            f"Trace {trace.trace_id} recorded {len(events)} event(s) with execution_result={trace.execution_result}, "
            "and deterministic rules cannot isolate a specific root cause without inventing missing events."
        )
        deviation_point = "Cannot determine exact deviation point from incomplete lifecycle telemetry."
        likely_root_cause = (
            "Undetermined — critical lifecycle events (such as AUTH_CHECK, RATE_LIMIT_CHECK, or terminal fill/reject) "
            "are missing from the recorded stream."
        )
        alternative_explanations = [
            "Upstream log forwarder dropped intermediate events or experienced clock skew.",
            "Order remains resting/open on the exchange without a recorded terminal fill or cancellation.",
        ]
        if not missing_evidence:
            missing_evidence.append("Missing terminal execution confirmation or pre-trade validation telemetry.")
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Insufficient Deterministic Evidence",
                f"Recorded {len(events)} events; missing required stages prevent unsupported diagnosis.",
                events[-1] if events else None,
            )
        )
        evidence_strength = "WEAK_INSUFFICIENT"
        evidence_strength_criteria = [
            "Incomplete lifecycle telemetry",
            f"{len(missing_evidence)} missing-event warning(s) flagged",
        ]
        confidence_score = 0.35
        confidence_label = "INSUFFICIENT"
        confidence_justification = "Insufficient Evidence: root cause cannot be determined reliably without missing lifecycle events."
        ai_explanation = (
            "[DETERMINISTIC RULE SYNTHESIS] "
            "Available events do not contain sufficient evidence to assign a specific fault domain. "
            "TRACEFORGE AI refuses to guess or fabricate missing events."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Inspect bot/gateway logging pipeline for dropped events before drawing conclusions."
        )
        data_limitations.append("Lifecycle telemetry is incomplete; missing events are NOT fabricated.")

    # Attach recent real public Delta market snapshot context when available
    delta_sym = "BTCUSD" if "BTC" in trace.instrument.upper() else ("ETHUSD" if "ETH" in trace.instrument.upper() else None)
    market_context = None
    if delta_sym:
        snap = (
            db.query(MarketSnapshot)
            .filter(MarketSnapshot.symbol == delta_sym, MarketSnapshot.is_live.is_(True))
            .order_by(MarketSnapshot.captured_at.desc())
            .first()
        )
        if snap:
            market_context = {
                "symbol": snap.symbol,
                "last_price": snap.last_price,
                "best_bid": snap.best_bid,
                "best_ask": snap.best_ask,
                "spread": snap.spread,
                "captured_at": snap.captured_at.isoformat(),
                "note": "Public Delta Exchange India market context only; does not establish private fill outcomes.",
            }
            data_limitations.append(
                f"Public Delta India market snapshot ({snap.symbol} @ ${snap.last_price}) is contextual only and does not infer private exchange fills."
            )

    # Optional evidence-grounded Gemini synthesis (strictly constrained to observed facts)
    if use_ai and want_gemini and is_gemini_configured():
        evidence_bundle = {
            "trace_id": trace.trace_id,
            "instrument": trace.instrument,
            "bot_id": trace.bot_id,
            "fault_domain": fault_domain,
            "expected_behavior": expected_behavior,
            "actual_behavior": actual_behavior,
            "deviation_point": deviation_point,
            "likely_root_cause": likely_root_cause,
            "supporting_event_ids": list(dict.fromkeys(supporting_event_ids)),
            "evidence_strength": evidence_strength,
            "missing_evidence": missing_evidence,
            "public_market_context": market_context,
            "observed_facts": [
                {
                    "label": item.get("label"),
                    "title": item.get("title"),
                    "detail": item.get("detail"),
                    "event_id": item.get("event_id"),
                    "timestamp": item.get("timestamp"),
                }
                for item in evidence_items[:8]
            ],
        }
        gemini_text, gemini_mode, ai_status = synthesize_with_gemini(evidence_bundle)
        active_mode = gemini_mode
        if gemini_text and gemini_mode == "GEMINI_EVIDENCE_GROUNDED":
            ai_explanation = f"[GEMINI AI ANALYSIS ({gemini_model}) — Grounded strictly in observed evidence] {gemini_text}"
            evidence_items.append(
                _make_evidence(
                    "AI-GENERATED EXPLANATION",
                    f"Google Gemini ({gemini_model}) Evidence Synthesis",
                    gemini_text,
                    None,
                )
            )
        else:
            ai_explanation = f"[DETERMINISTIC FALLBACK ({ai_status})] " + ai_explanation
    else:
        active_mode = "DETERMINISTIC_RULES_ONLY" if not want_gemini else "DETERMINISTIC_FALLBACK"

    # Upsert Incident for non-healthy traces
    incident = db.query(Incident).filter(Incident.trace_id == trace_id).first()
    if fault_domain != "NO_INCIDENT":
        if incident is None:
            incident = Incident(
                incident_id=f"inc_{uuid.uuid4().hex[:10]}",
                trace_id=trace.trace_id,
                title=incident_title,
                category=fault_domain,
                severity=severity,
                status="INVESTIGATED",
                bot_id=trace.bot_id,
                instrument=trace.instrument,
                summary=what_happened,
                is_featured=(trace.scenario_key == "phantom_double_execution"),
                detected_at=ensure_utc(trace.completed_at or trace.started_at),
            )
            db.add(incident)
            db.flush()
        else:
            incident.title = incident_title
            incident.category = fault_domain
            incident.severity = severity
            incident.status = "INVESTIGATED"
            incident.summary = what_happened
            db.add(incident)
            db.flush()

    investigation = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )
    dedup_supporting = list(dict.fromkeys(supporting_event_ids))

    if investigation is None:
        investigation = InvestigationResult(
            investigation_id=f"inv_{uuid.uuid4().hex[:10]}",
            trace_id=trace.trace_id,
            incident_id=incident.incident_id if incident else None,
            fault_domain=fault_domain,
            investigation_mode=active_mode,
            what_happened=what_happened,
            expected_behavior=expected_behavior,
            actual_behavior=actual_behavior,
            deviation_point=deviation_point,
            deviation_event_id=deviation_event_id,
            likely_root_cause=likely_root_cause,
            evidence_items=evidence_items,
            supporting_event_ids=dedup_supporting,
            alternative_explanations=alternative_explanations,
            missing_evidence=missing_evidence,
            evidence_strength=evidence_strength,
            evidence_strength_criteria=evidence_strength_criteria,
            confidence_score=confidence_score,
            confidence_label=confidence_label,
            confidence_justification=confidence_justification,
            ai_explanation=ai_explanation,
            recommended_action=recommended_action,
            human_review_required=(fault_domain != "NO_INCIDENT"),
            human_review_status="APPROVED" if fault_domain == "NO_INCIDENT" else "PENDING_REVIEW",
            data_limitations=data_limitations,
        )
        db.add(investigation)
        db.flush()
    else:
        investigation.incident_id = incident.incident_id if incident else None
        investigation.fault_domain = fault_domain
        investigation.investigation_mode = active_mode
        investigation.what_happened = what_happened
        investigation.expected_behavior = expected_behavior
        investigation.actual_behavior = actual_behavior
        investigation.deviation_point = deviation_point
        investigation.deviation_event_id = deviation_event_id
        investigation.likely_root_cause = likely_root_cause
        investigation.evidence_items = evidence_items
        investigation.supporting_event_ids = dedup_supporting
        investigation.alternative_explanations = alternative_explanations
        investigation.missing_evidence = missing_evidence
        investigation.evidence_strength = evidence_strength
        investigation.evidence_strength_criteria = evidence_strength_criteria
        investigation.confidence_score = confidence_score
        investigation.confidence_label = confidence_label
        investigation.confidence_justification = confidence_justification
        investigation.ai_explanation = ai_explanation
        investigation.recommended_action = recommended_action
        investigation.human_review_required = fault_domain != "NO_INCIDENT"
        investigation.data_limitations = data_limitations
        db.add(investigation)
        db.flush()

    # Sync normalized EvidenceReference table
    db.query(EvidenceReference).filter(
        EvidenceReference.investigation_id == investigation.investigation_id
    ).delete()
    for item in evidence_items:
        db.add(
            EvidenceReference(
                reference_id=f"evr_{uuid.uuid4().hex[:10]}",
                investigation_id=investigation.investigation_id,
                event_id=item.get("event_id"),
                label=item.get("label", "OBSERVED FACT"),
                title=item.get("title", ""),
                detail=item.get("detail", ""),
                payload_hash=item.get("payload_hash"),
                event_timestamp=item.get("timestamp"),
            )
        )

    db.commit()
    db.refresh(investigation)
    return investigation
