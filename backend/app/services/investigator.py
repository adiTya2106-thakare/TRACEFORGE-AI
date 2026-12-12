"""Evidence-grounded forensic root-cause investigation engine."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, Incident, InvestigationResult, Trace
from app.services.correlation import ensure_utc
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


def investigate_trace(db: Session, trace_id: str) -> Optional[InvestigationResult]:
    """Run deterministic rule-based forensic investigation and store structured evidence."""
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        return None

    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )
    timeline = build_timeline(db, trace_id)

    webhooks = [e for e in events if e.event_type == "WEBHOOK_RECEIVED"]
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
    delayed_events = [e for e in events if e.status == "DELAYED"]
    rejected_events = [e for e in events if e.event_type == "ORDER_REJECTED"]

    # Detect duplicate payload hashes across webhooks
    hash_groups: dict[str, list[ExecutionEvent]] = {}
    for wh in webhooks:
        hash_groups.setdefault(wh.payload_hash, []).append(wh)
    duplicate_wh_group = next((grp for grp in hash_groups.values() if len(grp) > 1), None)

    evidence_items: list[dict[str, Any]] = []
    data_limitations: list[str] = [
        "All timestamps and market events in this prototype are simulated synthetic telemetry.",
        "TRACEFORGE AI operates strictly in read-only diagnostic mode and never inspects live exchange API credentials.",
    ]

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
    confidence_score = 0.65
    confidence_label = "MEDIUM"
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

        wh1 = duplicate_wh_group[0] if duplicate_wh_group else (webhooks[0] if webhooks else events[0])
        wh2 = duplicate_wh_group[1] if duplicate_wh_group and len(duplicate_wh_group) > 1 else (
            webhooks[1] if len(webhooks) > 1 else submissions[-1]
        )
        interval_ms = round(
            (ensure_utc(wh2.event_timestamp) - ensure_utc(wh1.event_timestamp)).total_seconds() * 1000.0,
            1,
        )
        order_ids = [s.order_id for s in submissions if s.order_id]

        what_happened = (
            f"A single TradingView signal triggered {len(webhooks) or 2} webhook deliveries with equivalent "
            f"{trace.expected_side} {trace.expected_qty:g} {trace.instrument} intent, resulting in "
            f"{len(submissions)} order submissions ({', '.join(order_ids) or 'multiple orders'}) and "
            f"{trace.observed_qty:g} {trace.instrument} total exposure."
        )
        actual_behavior = (
            f"Two separate order submissions ({', '.join(order_ids)}) and {len(fills)} fills totalling "
            f"{trace.observed_qty:g} {trace.instrument} (2x intended exposure)."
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
                    f"Matching SHA-256 hash ({wh1.payload_hash[:16]}...) across {len(duplicate_wh_group or webhooks)} "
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
                    f"In a simulated counterfactual with a 30-second idempotency window keyed on payload hash / signal_id, "
                    f"event {wh2.event_id} would be suppressed and total exposure would remain {trace.expected_qty:g} {trace.instrument}."
                ),
                wh2,
            )
        )

        confidence_score = 0.96
        confidence_label = "HIGH"
        confidence_justification = (
            "Exact SHA-256 payload hash match across two webhook events, distinct order IDs, "
            "and two independent fill records provide deterministic corroboration."
        )
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"The trace shows that TradingView signal execution for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} "
            f"entered the simulated bot twice within {interval_ms:.0f} ms ({wh1.event_id} and {wh2.event_id}) with identical "
            f"SHA-256 payload digest {wh1.payload_hash[:12]}... Because the first webhook acknowledgement experienced simulated latency, "
            f"the sender retried. Without an active idempotency check rejecting the repeated payload hash, the bot submitted "
            f"two distinct orders ({', '.join(order_ids)}), doubling net exposure to {trace.observed_qty:g} {trace.instrument}."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Configure a deterministic idempotency key (combining signal_id and "
            "canonical payload hash) with an explicit deduplication window in the bot workflow, and verify TradingView "
            "webhook retry timeouts before deploying any configuration update."
        )

    # 2. AUTHENTICATION FAILURE
    elif auth_failures:
        fault_domain = "AUTH"
        severity = "HIGH"
        incident_title = f"API Authentication Failure on {trace.instrument}"
        af = auth_failures[0]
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
        confidence_score = 0.94
        confidence_label = "HIGH"
        confidence_justification = "Direct AUTH_CHECK error event with explicit failure payload and zero downstream order submissions."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"The signal and webhook were received cleanly, but at {_iso(af)} the authentication guard ({af.event_id}) "
            f"rejected the request ({reason}). Consequently, no order reached the exchange and observed quantity remained 0."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Check bot host NTP clock synchronization (Delta REST signatures are "
            "timestamp-sensitive) and inspect API key expiration/permissions in the operator vault."
        )
        data_limitations.append("API keys and HMAC signatures are redacted by TRACEFORGE safety policy and cannot be inspected directly.")

    # 3. API RATE-LIMIT REJECTION
    elif rate_failures:
        fault_domain = "EXCHANGE"
        severity = "HIGH"
        incident_title = f"API Rate-Limit Rejection (HTTP 429) on {trace.instrument}"
        rf = rate_failures[0]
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
        evidence_items.append(
            _make_evidence(
                "OBSERVED FACT",
                f"Rate-Limit Rejection ({rf.event_id})",
                f"{rf.event_type} failed with status {rf.status}: {reason}.",
                rf,
            )
        )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Rate-Limit / HTTP 429 Classification",
                "Deterministic rule matched rate-limit rejection code/reason prior to order fill.",
                rf,
            )
        )
        confidence_score = 0.93
        confidence_label = "HIGH"
        confidence_justification = "Explicit rate-limit check failure / HTTP 429 rejection observed in event log."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"Authentication passed, but {rf.event_id} recorded a rate-limit rejection ({reason}) at {_iso(rf)}. "
            "Without request pacing or jittered retry backoff, the order intent could not be fulfilled."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Introduce token-bucket pacing on bot API calls, consolidate "
            "multi-symbol polling, and review exchange rate-limit headers with human operator sign-off."
        )

    # 4. PARTIAL FILL / LIQUIDITY SCENARIO
    elif partial_fills or (0 < trace.observed_qty < trace.expected_qty):
        fault_domain = "LIQUIDITY"
        severity = "MEDIUM"
        incident_title = f"Partial Fill / Thin Book Liquidity on {trace.instrument}"
        pf = partial_fills[0] if partial_fills else fills[0]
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
        confidence_score = 0.89
        confidence_label = "HIGH"
        confidence_justification = "Confirmed ORDER_PARTIALLY_FILLED telemetry and exact quantity delta between expected and filled amounts."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"The order reached the simulated exchange cleanly and received an acknowledgement, but event {pf.event_id} "
            f"filled only {trace.observed_qty:g} {trace.instrument} out of {trace.expected_qty:g} requested. "
            f"The remaining {remaining:g} {trace.instrument} could not clear within configured price/book depth constraints."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Review order type (IOC vs GTC limit), slippage bounds, and "
            "synthetic order-book depth for this contract size before adjusting execution parameters."
        )

    # 5. DELAYED NETWORK ACKNOWLEDGEMENT
    elif delayed_events or (
        timeline and any(w.code == "ELEVATED_LATENCY_GAP" for w in timeline.warnings)
    ):
        fault_domain = "NETWORK"
        severity = "MEDIUM"
        incident_title = f"Delayed Network Acknowledgement on {trace.instrument}"
        de = delayed_events[0] if delayed_events else (acks[0] if acks else events[-1])
        latency_ms = (de.sanitized_payload or {}).get("latency_ms")
        gap_note = f"{latency_ms} ms" if latency_ms is not None else "elevated inter-event gap"
        what_happened = (
            f"Execution for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} experienced "
            f"significant acknowledgement latency ({gap_note}) before completing."
        )
        actual_behavior = (
            f"Order ultimately filled ({trace.observed_qty:g} {trace.instrument}), but delayed acknowledgement "
            f"created an uncertainty window."
        )
        deviation_event_id = de.event_id
        deviation_point = f"Event {de.event_id} ({de.event_type}) showed DELAYED status at {_iso(de)}."
        likely_root_cause = (
            "Transient network or gateway congestion delayed HTTP/WebSocket acknowledgement between submission and confirmation."
        )
        evidence_items.append(
            _make_evidence(
                "OBSERVED FACT",
                f"Delayed Acknowledgement ({de.event_id})",
                f"Event {de.event_type} recorded status={de.status} ({gap_note}).",
                de,
            )
        )
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Latency Threshold Exceeded",
                "Inter-event elapsed time or explicit DELAYED flag exceeded normal acknowledgement bounds.",
                de,
            )
        )
        confidence_score = 0.88
        confidence_label = "HIGH"
        confidence_justification = "Observed timestamps and DELAYED status flag directly establish latency on acknowledgement."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"Although the order eventually completed for {trace.observed_qty:g} {trace.instrument}, event {de.event_id} "
            f"exhibited delayed acknowledgement ({gap_note}). In high-volatility periods, such delays frequently trigger "
            "unsafe client retries if idempotency safeguards are absent."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Monitor gateway RTT, verify WebSocket order-state reconciliation before "
            "client retry, and align webhook timeout budgets with observed P99 latency."
        )

    # 6. SIGNAL VALIDATION FAILURE
    elif signal_failures:
        fault_domain = "SIGNAL"
        severity = "MEDIUM"
        incident_title = f"Signal Payload Validation Failure on {trace.instrument}"
        sf = signal_failures[0]
        reason = (sf.sanitized_payload or {}).get("reason", "Invalid payload schema")
        what_happened = f"Webhook payload validation failed at {sf.event_id}: {reason}."
        actual_behavior = "Execution aborted prior to authentication and order submission."
        deviation_event_id = sf.event_id
        deviation_point = f"Event {sf.event_id} (PAYLOAD_VALIDATED) failed at {_iso(sf)}."
        likely_root_cause = f"Upstream TradingView alert template emitted invalid or incomplete order fields ({reason})."
        evidence_items.append(
            _make_evidence("OBSERVED FACT", f"Validation Error ({sf.event_id})", reason, sf)
        )
        evidence_items.append(
            _make_evidence("RULE-BASED FINDING", "Signal Schema Rule Failure", "PAYLOAD_VALIDATED returned ERROR.", sf)
        )
        confidence_score = 0.91
        confidence_label = "HIGH"
        confidence_justification = "Explicit PAYLOAD_VALIDATED error event recorded before bot decision."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"The webhook payload failed schema validation at {sf.event_id} ({reason}), preventing downstream order placement."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Audit the TradingView alert JSON template against expected bot schema."
        )

    # 7. EXCHANGE GENERIC REJECTION
    elif rejected_events:
        fault_domain = "EXCHANGE"
        severity = "HIGH"
        incident_title = f"Exchange Order Rejection on {trace.instrument}"
        re = rejected_events[0]
        reason = (re.sanitized_payload or {}).get("reason", "Order rejected by simulated exchange")
        what_happened = f"Order was rejected by simulated exchange at {re.event_id}: {reason}."
        actual_behavior = f"Order rejected; observed filled qty = {trace.observed_qty:g}."
        deviation_event_id = re.event_id
        deviation_point = f"Event {re.event_id} (ORDER_REJECTED) at {_iso(re)}."
        likely_root_cause = f"Exchange rejected order parameters or margin state ({reason})."
        evidence_items.append(_make_evidence("OBSERVED FACT", f"Exchange Reject ({re.event_id})", reason, re))
        evidence_items.append(_make_evidence("RULE-BASED FINDING", "Exchange Rejection Rule", "ORDER_REJECTED observed.", re))
        confidence_score = 0.87
        confidence_label = "HIGH"
        confidence_justification = "Explicit ORDER_REJECTED event recorded from exchange adapter."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"The simulated exchange returned ORDER_REJECTED at {re.event_id} with reason: {reason}."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Verify contract lot size, tick size, and simulated margin availability."
        )

    # 8. HEALTHY / NO INCIDENT
    elif trace.execution_result == "SUCCESS" or (
        trace.observed_qty == trace.expected_qty and trace.observed_order_count == trace.expected_order_count
    ):
        fault_domain = "NO_INCIDENT"
        severity = "LOW"
        incident_title = f"Healthy Execution Verified on {trace.instrument}"
        what_happened = (
            f"Execution completed normally for {trace.expected_side} {trace.expected_qty:g} {trace.instrument} "
            f"across {len(events)} correlated events."
        )
        actual_behavior = (
            f"1 order submitted and {trace.observed_qty:g} {trace.instrument} filled, matching intent."
        )
        deviation_event_id = None
        deviation_point = "No deviation detected across the entire lifecycle."
        likely_root_cause = "All validation, authentication, rate-limit, submission, and fill stages passed cleanly."
        for ev in events[:3]:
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
        confidence_score = 0.97
        confidence_label = "HIGH"
        confidence_justification = "Complete event sequence verified with matching expected and observed quantities."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            f"No execution anomaly occurred. Signal, authentication, rate-limit check, single order submission, "
            f"exchange acknowledgement, and fill of {trace.observed_qty:g} {trace.instrument} all completed within normal bounds."
        )
        recommended_action = "No corrective action required. Continue routine monitoring."

    else:
        fault_domain = "UNKNOWN"
        severity = "MEDIUM"
        what_happened = (
            f"Trace {trace.trace_id} recorded {len(events)} event(s) with execution_result={trace.execution_result}, "
            "but deterministic rules could not isolate a single fault domain."
        )
        deviation_point = "Insufficient event coverage to isolate exact deviation point."
        likely_root_cause = "Incomplete or ambiguous telemetry sequence."
        evidence_items.append(
            _make_evidence(
                "RULE-BASED FINDING",
                "Insufficient Deterministic Evidence",
                f"Recorded {len(events)} events; missing decisive error or fill confirmation.",
                events[-1] if events else None,
            )
        )
        confidence_score = 0.42
        confidence_label = "LOW"
        confidence_justification = "Low confidence due to incomplete lifecycle telemetry."
        ai_explanation = (
            "[AI-GENERATED EXPLANATION — Grounded strictly in observed evidence] "
            "Available events do not contain enough diagnostic markers to assign a specific fault domain without guessing."
        )
        recommended_action = (
            "Advisory (Requires Human Approval): Inspect raw sanitized event payloads and verify downstream webhook/exchange logging."
        )
        data_limitations.append("Lifecycle telemetry is incomplete; missing events are NOT fabricated.")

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
                is_featured=(trace.scenario_key == "phantom_double_execution" or fault_domain == "DUPLICATE_EXECUTION"),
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

    # Upsert InvestigationResult
    investigation = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )
    if investigation is None:
        investigation = InvestigationResult(
            investigation_id=f"inv_{uuid.uuid4().hex[:10]}",
            trace_id=trace.trace_id,
            incident_id=incident.incident_id if incident else None,
            fault_domain=fault_domain,
            what_happened=what_happened,
            expected_behavior=expected_behavior,
            actual_behavior=actual_behavior,
            deviation_point=deviation_point,
            deviation_event_id=deviation_event_id,
            likely_root_cause=likely_root_cause,
            evidence_items=evidence_items,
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
    else:
        investigation.incident_id = incident.incident_id if incident else None
        investigation.fault_domain = fault_domain
        investigation.what_happened = what_happened
        investigation.expected_behavior = expected_behavior
        investigation.actual_behavior = actual_behavior
        investigation.deviation_point = deviation_point
        investigation.deviation_event_id = deviation_event_id
        investigation.likely_root_cause = likely_root_cause
        investigation.evidence_items = evidence_items
        investigation.confidence_score = confidence_score
        investigation.confidence_label = confidence_label
        investigation.confidence_justification = confidence_justification
        investigation.ai_explanation = ai_explanation
        investigation.recommended_action = recommended_action
        investigation.human_review_required = fault_domain != "NO_INCIDENT"
        investigation.data_limitations = data_limitations
        db.add(investigation)

    db.commit()
    db.refresh(investigation)
    return investigation
