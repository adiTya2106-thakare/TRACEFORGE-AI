"""Synthetic demo scenario loader (idempotent across repeated loads) and reset manager."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models import (
    EvidenceReference,
    ExecutionEvent,
    Incident,
    InvestigationResult,
    PatternRecord,
    ReplaySession,
    Report,
    SimulatedOrder,
    Trace,
    WebhookDelivery,
)
from app.services.correlation import compute_payload_hash, recompute_trace_metrics, sanitize_payload
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace


def _create_trace_with_events(
    db: Session,
    *,
    trace_id: str,
    bot_id: str,
    instrument: str,
    strategy_name: str,
    expected_side: str,
    expected_qty: float,
    scenario_key: str,
    events_spec: list[dict[str, Any]],
) -> Trace:
    existing = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if existing:
        return existing

    base_ts = events_spec[0]["ts"]
    trace = Trace(
        trace_id=trace_id,
        bot_id=bot_id,
        instrument=instrument,
        strategy_name=strategy_name,
        expected_side=expected_side,
        expected_qty=expected_qty,
        observed_qty=0.0,
        expected_order_count=1,
        observed_order_count=0,
        execution_result="IN_PROGRESS",
        status="ACTIVE",
        is_simulated=True,
        scenario_key=scenario_key,
        started_at=base_ts,
    )
    db.add(trace)
    db.flush()

    for idx, spec in enumerate(events_spec, start=1):
        sanitized = sanitize_payload(spec["payload"])
        ev = ExecutionEvent(
            trace_id=trace_id,
            event_id=spec["event_id"],
            event_type=spec["event_type"],
            sequence_index=idx,
            branch_id=spec.get("branch_id", "main"),
            bot_id=bot_id,
            instrument=instrument,
            order_id=spec.get("order_id"),
            event_timestamp=spec["ts"],
            timestamp_precision=spec.get("precision", "millisecond"),
            is_simulated_timestamp=True,
            source=spec["source"],
            payload_hash=compute_payload_hash(sanitized),
            sanitized_payload=sanitized,
            status=spec["status"],
            correlation_info=spec.get("correlation_info", {}),
            related_event_ids=spec.get("related_event_ids", []),
            evidence_summary=spec["evidence_summary"],
        )
        db.add(ev)

    db.flush()
    recompute_trace_metrics(db, trace)
    db.commit()
    db.refresh(trace)
    return trace


def reset_demo_data(db: Session) -> dict[str, int]:
    """Safely wipe all stored traces, events, deliveries, orders, incidents, investigations, replays, reports, and patterns."""
    counts = {
        "reports": db.query(Report).delete(),
        "replays": db.query(ReplaySession).delete(),
        "evidence_references": db.query(EvidenceReference).delete(),
        "investigations": db.query(InvestigationResult).delete(),
        "incidents": db.query(Incident).delete(),
        "webhook_deliveries": db.query(WebhookDelivery).delete(),
        "simulated_orders": db.query(SimulatedOrder).delete(),
        "events": db.query(ExecutionEvent).delete(),
        "traces": db.query(Trace).delete(),
        "patterns": db.query(PatternRecord).delete(),
    }
    db.commit()
    return counts


def load_demo_data(db: Session, force_reload: bool = False) -> dict[str, Any]:
    """Idempotently load all 9 synthetic traces (8 canonical scenarios + 1 extra recurring pattern trace)."""
    if force_reload:
        reset_demo_data(db)

    now = datetime(2026, 12, 12, 4, 15, 0, tzinfo=timezone.utc)
    created_ids: list[str] = []

    def ensure_scenario(**kwargs):
        tid = kwargs["trace_id"]
        if db.query(Trace).filter(Trace.trace_id == tid).first() is None:
            _create_trace_with_events(db, **kwargs)
            created_ids.append(tid)

    # 1. SIGNATURE SCENARIO: PHANTOM DOUBLE-EXECUTION (2 BTC-PERP -> 4 BTC-PERP)
    wh_payload_btc = {
        "strategy": "TV_Breakout_Alpha_v4",
        "signal_id": "sig_tv_99812",
        "action": "BUY",
        "instrument": "BTC-PERP",
        "qty": 2.0,
        "order_type": "MARKET",
        "api_secret": "tv_webhook_token_redacted_demo",
    }
    t1 = now - timedelta(minutes=42)
    ensure_scenario(
        trace_id="trc_delta_phantom01",
        bot_id="bot_delta_btc_01",
        instrument="BTC-PERP",
        strategy_name="TV_Breakout_Alpha_v4",
        expected_side="BUY",
        expected_qty=2.0,
        scenario_key="phantom_double_execution",
        events_spec=[
            {
                "event_id": "evt_ph_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t1,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_99812", "side": "BUY", "qty": 2.0, "instrument": "BTC-PERP", "bar_close": 94210.5},
                "correlation_info": {"signal_id": "sig_tv_99812"},
                "evidence_summary": "TradingView alert fired BUY 2 BTC-PERP at bar close 94210.5.",
            },
            {
                "event_id": "evt_ph_02",
                "event_type": "WEBHOOK_DISPATCHED",
                "ts": t1 + timedelta(milliseconds=110),
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": wh_payload_btc,
                "correlation_info": {"signal_id": "sig_tv_99812", "attempt": 1},
                "related_event_ids": ["evt_ph_01"],
                "evidence_summary": "TradingView dispatched webhook attempt #1.",
            },
            {
                "event_id": "evt_ph_03",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t1 + timedelta(milliseconds=240),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": wh_payload_btc,
                "correlation_info": {"signal_id": "sig_tv_99812", "attempt": 1},
                "related_event_ids": ["evt_ph_02"],
                "evidence_summary": "Bot webhook gateway received attempt #1 (HTTP response delayed due to simulated latency).",
            },
            {
                "event_id": "evt_ph_04",
                "event_type": "PAYLOAD_VALIDATED",
                "ts": t1 + timedelta(milliseconds=290),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "payload": {"valid": True, "side": "BUY", "qty": 2.0, "instrument": "BTC-PERP"},
                "correlation_info": {"signal_id": "sig_tv_99812"},
                "related_event_ids": ["evt_ph_03"],
                "evidence_summary": "Payload schema validated for BUY 2 BTC-PERP.",
            },
            {
                "event_id": "evt_ph_05",
                "event_type": "BOT_DECISION",
                "ts": t1 + timedelta(milliseconds=340),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "payload": {"decision": "PLACE_ORDER", "idempotency_checked": False, "client_order_id": "cli_btc_99812_a"},
                "correlation_info": {"signal_id": "sig_tv_99812", "client_order_id": "cli_btc_99812_a"},
                "related_event_ids": ["evt_ph_04"],
                "evidence_summary": "Bot approved order submission #1 without idempotency cache check.",
            },
            {
                "event_id": "evt_ph_06",
                "event_type": "AUTH_CHECK",
                "ts": t1 + timedelta(milliseconds=390),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True, "clock_skew_ms": 42, "api_key": "sim_key_01"},
                "correlation_info": {"client_order_id": "cli_btc_99812_a"},
                "related_event_ids": ["evt_ph_05"],
                "evidence_summary": "Simulated HMAC authentication succeeded (42ms skew).",
            },
            {
                "event_id": "evt_ph_07",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t1 + timedelta(milliseconds=430),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 48, "window_sec": 10},
                "related_event_ids": ["evt_ph_06"],
                "evidence_summary": "Rate limit check passed (48/50 tokens remaining).",
            },
            {
                "event_id": "evt_ph_08",
                "event_type": "ORDER_SUBMITTED",
                "ts": t1 + timedelta(milliseconds=520),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_101",
                "payload": {"order_id": "ord_sim_btc_101", "side": "BUY", "qty": 2.0, "instrument": "BTC-PERP"},
                "correlation_info": {"client_order_id": "cli_btc_99812_a"},
                "related_event_ids": ["evt_ph_07"],
                "evidence_summary": "Submitted order ord_sim_btc_101 for BUY 2 BTC-PERP.",
            },
            {
                "event_id": "evt_ph_09",
                "event_type": "EXCHANGE_ACK",
                "ts": t1 + timedelta(milliseconds=3120),
                "source": "DeltaExchangeSim",
                "status": "DELAYED",
                "order_id": "ord_sim_btc_101",
                "payload": {"order_id": "ord_sim_btc_101", "ack_status": "ACCEPTED", "latency_ms": 2600},
                "related_event_ids": ["evt_ph_08"],
                "evidence_summary": "Simulated gateway ACK delayed by 2600ms; upstream webhook sender timed out at 2500ms.",
            },
            {
                "event_id": "evt_ph_10",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t1 + timedelta(milliseconds=3480),
                "branch_id": "retry-branch-1",
                "source": "WebhookGateway",
                "status": "DUPLICATE",
                "payload": wh_payload_btc,
                "correlation_info": {"signal_id": "sig_tv_99812", "attempt": 2, "retry_reason": "http_ack_timeout"},
                "related_event_ids": ["evt_ph_03", "evt_ph_09"],
                "evidence_summary": "Duplicate webhook attempt #2 received 3240ms after attempt #1 with identical SHA-256 payload hash.",
            },
            {
                "event_id": "evt_ph_11",
                "event_type": "ORDER_FILLED",
                "ts": t1 + timedelta(milliseconds=3590),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_101",
                "payload": {"order_id": "ord_sim_btc_101", "filled_qty": 2.0, "avg_price": 94218.0, "instrument": "BTC-PERP"},
                "related_event_ids": ["evt_ph_09"],
                "evidence_summary": "First order ord_sim_btc_101 filled 2.0 BTC-PERP @ 94,218.0.",
            },
            {
                "event_id": "evt_ph_12",
                "event_type": "ORDER_SUBMITTED",
                "ts": t1 + timedelta(milliseconds=3720),
                "branch_id": "retry-branch-1",
                "source": "AlgoBot",
                "status": "DUPLICATE",
                "order_id": "ord_sim_btc_102",
                "payload": {"order_id": "ord_sim_btc_102", "side": "BUY", "qty": 2.0, "instrument": "BTC-PERP", "client_order_id": "cli_btc_99812_b"},
                "correlation_info": {"client_order_id": "cli_btc_99812_b"},
                "related_event_ids": ["evt_ph_10"],
                "evidence_summary": "Bot submitted second order ord_sim_btc_102 for BUY 2 BTC-PERP from retry webhook.",
            },
            {
                "event_id": "evt_ph_13",
                "event_type": "EXCHANGE_ACK",
                "ts": t1 + timedelta(milliseconds=3860),
                "branch_id": "retry-branch-1",
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_102",
                "payload": {"order_id": "ord_sim_btc_102", "ack_status": "ACCEPTED", "latency_ms": 140},
                "related_event_ids": ["evt_ph_12"],
                "evidence_summary": "Exchange acknowledged second order ord_sim_btc_102 in 140ms.",
            },
            {
                "event_id": "evt_ph_14",
                "event_type": "ORDER_FILLED",
                "ts": t1 + timedelta(milliseconds=3980),
                "branch_id": "retry-branch-1",
                "source": "DeltaExchangeSim",
                "status": "WARNING",
                "order_id": "ord_sim_btc_102",
                "payload": {"order_id": "ord_sim_btc_102", "filled_qty": 2.0, "avg_price": 94235.5, "instrument": "BTC-PERP"},
                "related_event_ids": ["evt_ph_13"],
                "evidence_summary": "Second order ord_sim_btc_102 filled 2.0 BTC-PERP @ 94,235.5 — cumulative exposure now 4.0 BTC-PERP.",
            },
        ],
    )

    # 2. EXPIRED AUTHENTICATION
    t2 = now - timedelta(minutes=95)
    ensure_scenario(
        trace_id="trc_delta_authfail02",
        bot_id="bot_delta_eth_02",
        instrument="ETH-PERP",
        strategy_name="ETH_MeanRev_v2",
        expected_side="SELL",
        expected_qty=5.0,
        scenario_key="expired_authentication",
        events_spec=[
            {
                "event_id": "evt_au_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t2,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_44102", "side": "SELL", "qty": 5.0, "instrument": "ETH-PERP"},
                "correlation_info": {"signal_id": "sig_tv_44102"},
                "evidence_summary": "TradingView triggered SELL 5 ETH-PERP.",
            },
            {
                "event_id": "evt_au_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t2 + timedelta(milliseconds=180),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_44102", "side": "SELL", "qty": 5.0, "instrument": "ETH-PERP"},
                "correlation_info": {"signal_id": "sig_tv_44102"},
                "evidence_summary": "Webhook received cleanly by bot gateway.",
            },
            {
                "event_id": "evt_au_03",
                "event_type": "PAYLOAD_VALIDATED",
                "ts": t2 + timedelta(milliseconds=220),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "payload": {"valid": True},
                "evidence_summary": "Payload schema valid.",
            },
            {
                "event_id": "evt_au_04",
                "event_type": "AUTH_CHECK",
                "ts": t2 + timedelta(milliseconds=290),
                "source": "AuthGuard",
                "status": "ERROR",
                "payload": {"reason": "Expired HMAC timestamp (skew 18,400ms > 5,000ms limit)", "signature": "hmac_redacted"},
                "evidence_summary": "AUTH_CHECK failed: Expired HMAC timestamp (18.4s clock drift).",
            },
        ],
    )

    # 3. API RATE-LIMIT REJECTION
    t3 = now - timedelta(minutes=140)
    ensure_scenario(
        trace_id="trc_delta_ratelim03",
        bot_id="bot_delta_sol_03",
        instrument="SOL-PERP",
        strategy_name="SOL_Scalp_Grid_v1",
        expected_side="BUY",
        expected_qty=25.0,
        scenario_key="rate_limit_rejection",
        events_spec=[
            {
                "event_id": "evt_rl_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t3,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_55210", "side": "BUY", "qty": 25.0, "instrument": "SOL-PERP"},
                "correlation_info": {"signal_id": "sig_tv_55210"},
                "evidence_summary": "TradingView triggered BUY 25 SOL-PERP.",
            },
            {
                "event_id": "evt_rl_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t3 + timedelta(milliseconds=150),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_55210", "side": "BUY", "qty": 25.0, "instrument": "SOL-PERP"},
                "evidence_summary": "Webhook ingested.",
            },
            {
                "event_id": "evt_rl_03",
                "event_type": "AUTH_CHECK",
                "ts": t3 + timedelta(milliseconds=210),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Authentication succeeded.",
            },
            {
                "event_id": "evt_rl_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t3 + timedelta(milliseconds=260),
                "source": "RateLimiter",
                "status": "ERROR",
                "payload": {"reason": "HTTP 429 Too Many Requests (52/50 req per 10s window)", "retry_after_ms": 4200},
                "evidence_summary": "Rate limit exceeded (52/50 requests in 10s window); HTTP 429 enforced.",
            },
            {
                "event_id": "evt_rl_05",
                "event_type": "ORDER_REJECTED",
                "ts": t3 + timedelta(milliseconds=310),
                "source": "DeltaExchangeSim",
                "status": "ERROR",
                "order_id": "ord_sim_sol_rej03",
                "payload": {"reason": "HTTP 429 rate limit exceeded"},
                "evidence_summary": "Order rejected due to rate-limit quota exhaustion.",
            },
        ],
    )

    # 4. DELAYED NETWORK ACKNOWLEDGEMENT
    t4 = now - timedelta(minutes=190)
    ensure_scenario(
        trace_id="trc_delta_netdelay04",
        bot_id="bot_delta_btc_01",
        instrument="BTC-PERP",
        strategy_name="TV_Breakout_Alpha_v4",
        expected_side="SELL",
        expected_qty=1.5,
        scenario_key="delayed_network_ack",
        events_spec=[
            {
                "event_id": "evt_nd_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t4,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_61040", "side": "SELL", "qty": 1.5, "instrument": "BTC-PERP"},
                "correlation_info": {"signal_id": "sig_tv_61040"},
                "evidence_summary": "TradingView alert fired SELL 1.5 BTC-PERP.",
            },
            {
                "event_id": "evt_nd_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t4 + timedelta(milliseconds=160),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_61040", "side": "SELL", "qty": 1.5, "instrument": "BTC-PERP"},
                "evidence_summary": "Webhook received.",
            },
            {
                "event_id": "evt_nd_03",
                "event_type": "AUTH_CHECK",
                "ts": t4 + timedelta(milliseconds=210),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Auth passed.",
            },
            {
                "event_id": "evt_nd_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t4 + timedelta(milliseconds=240),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 41},
                "evidence_summary": "Rate limit passed.",
            },
            {
                "event_id": "evt_nd_05",
                "event_type": "ORDER_SUBMITTED",
                "ts": t4 + timedelta(milliseconds=310),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_401",
                "payload": {"order_id": "ord_sim_btc_401", "side": "SELL", "qty": 1.5, "instrument": "BTC-PERP"},
                "evidence_summary": "Submitted order ord_sim_btc_401.",
            },
            {
                "event_id": "evt_nd_06",
                "event_type": "EXCHANGE_ACK",
                "ts": t4 + timedelta(milliseconds=4210),
                "source": "DeltaExchangeSim",
                "status": "DELAYED",
                "order_id": "ord_sim_btc_401",
                "payload": {"order_id": "ord_sim_btc_401", "latency_ms": 3900, "ack_status": "ACCEPTED"},
                "evidence_summary": "Exchange ACK delayed 3,900ms due to simulated network congestion.",
            },
            {
                "event_id": "evt_nd_07",
                "event_type": "ORDER_FILLED",
                "ts": t4 + timedelta(milliseconds=4360),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_401",
                "payload": {"order_id": "ord_sim_btc_401", "filled_qty": 1.5, "avg_price": 94110.0},
                "evidence_summary": "Order eventually filled 1.5 BTC-PERP without duplicate submission.",
            },
        ],
    )

    # 5. PARTIAL FILL / LIQUIDITY SCENARIO
    t5 = now - timedelta(minutes=235)
    ensure_scenario(
        trace_id="trc_delta_partial05",
        bot_id="bot_delta_opt_04",
        instrument="ETH-PERP",
        strategy_name="ETH_Liquidity_Sniper",
        expected_side="BUY",
        expected_qty=10.0,
        scenario_key="partial_fill_liquidity",
        events_spec=[
            {
                "event_id": "evt_pf_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t5,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_77015", "side": "BUY", "qty": 10.0, "instrument": "ETH-PERP"},
                "correlation_info": {"signal_id": "sig_tv_77015"},
                "evidence_summary": "TradingView triggered BUY 10 ETH-PERP.",
            },
            {
                "event_id": "evt_pf_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t5 + timedelta(milliseconds=140),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_77015", "side": "BUY", "qty": 10.0, "instrument": "ETH-PERP"},
                "evidence_summary": "Webhook received.",
            },
            {
                "event_id": "evt_pf_03",
                "event_type": "AUTH_CHECK",
                "ts": t5 + timedelta(milliseconds=190),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Auth verified.",
            },
            {
                "event_id": "evt_pf_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t5 + timedelta(milliseconds=230),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 45},
                "evidence_summary": "Rate limit passed.",
            },
            {
                "event_id": "evt_pf_05",
                "event_type": "ORDER_SUBMITTED",
                "ts": t5 + timedelta(milliseconds=290),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_eth_501",
                "payload": {"order_id": "ord_sim_eth_501", "side": "BUY", "qty": 10.0, "order_type": "IOC_LIMIT", "limit_price": 3422.5},
                "evidence_summary": "Submitted IOC Limit BUY 10 ETH-PERP @ 3,422.5.",
            },
            {
                "event_id": "evt_pf_06",
                "event_type": "EXCHANGE_ACK",
                "ts": t5 + timedelta(milliseconds=380),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_eth_501",
                "payload": {"order_id": "ord_sim_eth_501", "ack_status": "ACCEPTED"},
                "evidence_summary": "Exchange accepted order ord_sim_eth_501.",
            },
            {
                "event_id": "evt_pf_07",
                "event_type": "ORDER_PARTIALLY_FILLED",
                "ts": t5 + timedelta(milliseconds=460),
                "source": "DeltaExchangeSim",
                "status": "WARNING",
                "order_id": "ord_sim_eth_501",
                "payload": {"order_id": "ord_sim_eth_501", "filled_qty": 4.2, "unfilled_qty": 5.8, "avg_price": 3421.8, "reason": "Insufficient ask depth inside 3422.5 limit"},
                "evidence_summary": "Partial fill: 4.2 / 10.0 ETH-PERP filled; remaining 5.8 cancelled by IOC limit.",
            },
        ],
    )

    # 6. SUCCESSFUL EXECUTION — NO INCIDENT
    t6 = now - timedelta(minutes=18)
    ensure_scenario(
        trace_id="trc_delta_healthy06",
        bot_id="bot_delta_btc_01",
        instrument="BTC-PERP",
        strategy_name="TV_Breakout_Alpha_v4",
        expected_side="BUY",
        expected_qty=1.0,
        scenario_key="healthy_execution",
        events_spec=[
            {
                "event_id": "evt_ok_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t6,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_88001", "side": "BUY", "qty": 1.0, "instrument": "BTC-PERP"},
                "correlation_info": {"signal_id": "sig_tv_88001"},
                "evidence_summary": "TradingView triggered BUY 1.0 BTC-PERP.",
            },
            {
                "event_id": "evt_ok_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t6 + timedelta(milliseconds=120),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_88001", "side": "BUY", "qty": 1.0, "instrument": "BTC-PERP"},
                "evidence_summary": "Webhook received cleanly in 120ms.",
            },
            {
                "event_id": "evt_ok_03",
                "event_type": "PAYLOAD_VALIDATED",
                "ts": t6 + timedelta(milliseconds=155),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "payload": {"valid": True},
                "evidence_summary": "Schema validation passed.",
            },
            {
                "event_id": "evt_ok_04",
                "event_type": "AUTH_CHECK",
                "ts": t6 + timedelta(milliseconds=195),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True, "clock_skew_ms": 18},
                "evidence_summary": "HMAC signature valid.",
            },
            {
                "event_id": "evt_ok_05",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t6 + timedelta(milliseconds=225),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 49},
                "evidence_summary": "Rate limit passed.",
            },
            {
                "event_id": "evt_ok_06",
                "event_type": "ORDER_SUBMITTED",
                "ts": t6 + timedelta(milliseconds=285),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_601",
                "payload": {"order_id": "ord_sim_btc_601", "side": "BUY", "qty": 1.0, "instrument": "BTC-PERP"},
                "evidence_summary": "Submitted single order ord_sim_btc_601.",
            },
            {
                "event_id": "evt_ok_07",
                "event_type": "EXCHANGE_ACK",
                "ts": t6 + timedelta(milliseconds=390),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_601",
                "payload": {"order_id": "ord_sim_btc_601", "latency_ms": 105},
                "evidence_summary": "Exchange acknowledged ord_sim_btc_601 in 105ms.",
            },
            {
                "event_id": "evt_ok_08",
                "event_type": "ORDER_FILLED",
                "ts": t6 + timedelta(milliseconds=450),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_601",
                "payload": {"order_id": "ord_sim_btc_601", "filled_qty": 1.0, "avg_price": 94260.0},
                "evidence_summary": "Order ord_sim_btc_601 filled 1.0 BTC-PERP @ 94,260.0 (matches intent).",
            },
        ],
    )

    # 7. DUPLICATE WEBHOOK EXECUTION ON ETH-PERP
    wh_payload_eth_dup = {
        "strategy": "ETH_MeanRev_v2",
        "signal_id": "sig_tv_99904",
        "action": "SELL",
        "instrument": "ETH-PERP",
        "qty": 3.0,
    }
    t7 = now - timedelta(minutes=310)
    ensure_scenario(
        trace_id="trc_delta_dupretry07",
        bot_id="bot_delta_eth_02",
        instrument="ETH-PERP",
        strategy_name="ETH_MeanRev_v2",
        expected_side="SELL",
        expected_qty=3.0,
        scenario_key="recurring_duplicate_eth",
        events_spec=[
            {
                "event_id": "evt_dr_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t7,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_99904", "side": "SELL", "qty": 3.0},
                "evidence_summary": "TradingView fired SELL 3 ETH-PERP.",
            },
            {
                "event_id": "evt_dr_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t7 + timedelta(milliseconds=190),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": wh_payload_eth_dup,
                "evidence_summary": "Webhook attempt #1 received.",
            },
            {
                "event_id": "evt_dr_03",
                "event_type": "AUTH_CHECK",
                "ts": t7 + timedelta(milliseconds=250),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Auth passed.",
            },
            {
                "event_id": "evt_dr_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t7 + timedelta(milliseconds=280),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 40},
                "evidence_summary": "Rate limit passed.",
            },
            {
                "event_id": "evt_dr_05",
                "event_type": "ORDER_SUBMITTED",
                "ts": t7 + timedelta(milliseconds=350),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_eth_701",
                "payload": {"order_id": "ord_sim_eth_701", "qty": 3.0},
                "evidence_summary": "Submitted ord_sim_eth_701.",
            },
            {
                "event_id": "evt_dr_06",
                "event_type": "EXCHANGE_ACK",
                "ts": t7 + timedelta(milliseconds=2750),
                "source": "DeltaExchangeSim",
                "status": "DELAYED",
                "order_id": "ord_sim_eth_701",
                "payload": {"order_id": "ord_sim_eth_701", "latency_ms": 2400},
                "evidence_summary": "Simulated gateway ACK delayed 2400ms.",
            },
            {
                "event_id": "evt_dr_07",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t7 + timedelta(milliseconds=2990),
                "branch_id": "retry-branch-1",
                "source": "WebhookGateway",
                "status": "DUPLICATE",
                "payload": wh_payload_eth_dup,
                "evidence_summary": "Retry webhook #2 received with matching SHA-256 hash.",
            },
            {
                "event_id": "evt_dr_08",
                "event_type": "ORDER_FILLED",
                "ts": t7 + timedelta(milliseconds=3100),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_eth_701",
                "payload": {"order_id": "ord_sim_eth_701", "filled_qty": 3.0},
                "evidence_summary": "Order ord_sim_eth_701 filled 3.0 ETH-PERP.",
            },
            {
                "event_id": "evt_dr_09",
                "event_type": "ORDER_SUBMITTED",
                "ts": t7 + timedelta(milliseconds=3210),
                "branch_id": "retry-branch-1",
                "source": "AlgoBot",
                "status": "DUPLICATE",
                "order_id": "ord_sim_eth_702",
                "payload": {"order_id": "ord_sim_eth_702", "qty": 3.0},
                "evidence_summary": "Duplicate order ord_sim_eth_702 submitted.",
            },
            {
                "event_id": "evt_dr_10",
                "event_type": "ORDER_FILLED",
                "ts": t7 + timedelta(milliseconds=3420),
                "branch_id": "retry-branch-1",
                "source": "DeltaExchangeSim",
                "status": "WARNING",
                "order_id": "ord_sim_eth_702",
                "payload": {"order_id": "ord_sim_eth_702", "filled_qty": 3.0},
                "evidence_summary": "Duplicate fill 3.0 ETH-PERP (6.0 total vs 3.0 expected).",
            },
        ],
    )

    # 8. UNEXPECTED SLIPPAGE ON BTC-PERP
    t8 = now - timedelta(minutes=270)
    ensure_scenario(
        trace_id="trc_delta_slippage08",
        bot_id="bot_delta_btc_01",
        instrument="BTC-PERP",
        strategy_name="TV_Breakout_Alpha_v4",
        expected_side="BUY",
        expected_qty=4.0,
        scenario_key="unexpected_slippage",
        events_spec=[
            {
                "event_id": "evt_sl_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t8,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_88412", "side": "BUY", "qty": 4.0, "expected_price": 94150.0},
                "correlation_info": {"signal_id": "sig_tv_88412"},
                "evidence_summary": "TradingView fired BUY 4 BTC-PERP at benchmark 94,150.0.",
            },
            {
                "event_id": "evt_sl_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t8 + timedelta(milliseconds=135),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_88412", "side": "BUY", "qty": 4.0, "order_type": "MARKET"},
                "evidence_summary": "Webhook received cleanly.",
            },
            {
                "event_id": "evt_sl_03",
                "event_type": "AUTH_CHECK",
                "ts": t8 + timedelta(milliseconds=185),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Auth passed.",
            },
            {
                "event_id": "evt_sl_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t8 + timedelta(milliseconds=215),
                "source": "RateLimiter",
                "status": "SUCCESS",
                "payload": {"remaining_quota": 46},
                "evidence_summary": "Rate limit passed.",
            },
            {
                "event_id": "evt_sl_05",
                "event_type": "ORDER_SUBMITTED",
                "ts": t8 + timedelta(milliseconds=275),
                "source": "AlgoBot",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_801",
                "payload": {"order_id": "ord_sim_btc_801", "side": "BUY", "qty": 4.0, "expected_price": 94150.0},
                "evidence_summary": "Submitted MARKET BUY 4 BTC-PERP.",
            },
            {
                "event_id": "evt_sl_06",
                "event_type": "EXCHANGE_ACK",
                "ts": t8 + timedelta(milliseconds=395),
                "source": "DeltaExchangeSim",
                "status": "SUCCESS",
                "order_id": "ord_sim_btc_801",
                "payload": {"order_id": "ord_sim_btc_801", "ack_status": "ACCEPTED", "latency_ms": 120},
                "evidence_summary": "Exchange accepted order ord_sim_btc_801.",
            },
            {
                "event_id": "evt_sl_07",
                "event_type": "ORDER_FILLED",
                "ts": t8 + timedelta(milliseconds=470),
                "source": "DeltaExchangeSim",
                "status": "WARNING",
                "order_id": "ord_sim_btc_801",
                "payload": {
                    "order_id": "ord_sim_btc_801",
                    "filled_qty": 4.0,
                    "expected_price": 94150.0,
                    "avg_price": 94743.1,
                    "slippage_bps": 63.0,
                },
                "evidence_summary": "Order ord_sim_btc_801 filled 4.0 BTC-PERP @ 94,743.1 (63 bps adverse slippage vs 94,150.0).",
            },
        ],
    )

    # 9. RECURRING PATTERN TRACE: Second Rate-Limit Rejection on SOL-PERP
    t9 = now - timedelta(minutes=380)
    # Clean up legacy v1 trace_id if upgrading an existing local SQLite database
    legacy_rl8 = db.query(Trace).filter(Trace.trace_id == "trc_delta_ratelim08").first()
    if legacy_rl8:
        db.delete(legacy_rl8)
        db.flush()

    ensure_scenario(
        trace_id="trc_delta_ratelim09",
        bot_id="bot_delta_sol_03",
        instrument="SOL-PERP",
        strategy_name="SOL_Scalp_Grid_v1",
        expected_side="SELL",
        expected_qty=15.0,
        scenario_key="recurring_rate_limit_sol",
        events_spec=[
            {
                "event_id": "evt_rl9_01",
                "event_type": "SIGNAL_RECEIVED",
                "ts": t9,
                "source": "TradingView",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_55011", "side": "SELL", "qty": 15.0},
                "evidence_summary": "TradingView fired SELL 15 SOL-PERP.",
            },
            {
                "event_id": "evt_rl9_02",
                "event_type": "WEBHOOK_RECEIVED",
                "ts": t9 + timedelta(milliseconds=120),
                "source": "WebhookGateway",
                "status": "SUCCESS",
                "payload": {"signal_id": "sig_tv_55011", "side": "SELL", "qty": 15.0},
                "evidence_summary": "Webhook received.",
            },
            {
                "event_id": "evt_rl9_03",
                "event_type": "AUTH_CHECK",
                "ts": t9 + timedelta(milliseconds=170),
                "source": "AuthGuard",
                "status": "SUCCESS",
                "payload": {"signature_valid": True},
                "evidence_summary": "Auth passed.",
            },
            {
                "event_id": "evt_rl9_04",
                "event_type": "RATE_LIMIT_CHECK",
                "ts": t9 + timedelta(milliseconds=220),
                "source": "RateLimiter",
                "status": "ERROR",
                "payload": {"reason": "HTTP 429 Too Many Requests (burst limit exceeded)"},
                "evidence_summary": "Rate limit exceeded; order blocked.",
            },
        ],
    )

    # Investigate / build replays / generate reports for newly inserted scenarios (or when upgrading v1->v2)
    target_traces = db.query(Trace).all()
    for tr in target_traces:
        if not tr.webhook_deliveries and tr.events:
            recompute_trace_metrics(db, tr)
            db.commit()
        if tr.trace_id in created_ids or force_reload or not tr.investigations:
            investigate_trace(db, tr.trace_id, use_ai=False)
            get_or_create_replay(db, tr.trace_id)
            generate_report_for_trace(db, tr.trace_id)

    compute_pattern_intelligence(db)

    total = len(target_traces)
    if created_ids:
        msg = f"Loaded {len(created_ids)} synthetic scenario trace(s) ({total} total stored traces)."
    else:
        msg = f"All 9 canonical demo traces are already loaded ({total} total stored traces). No duplicates created."

    return {
        "loaded": len(created_ids) > 0,
        "newly_added": len(created_ids),
        "message": msg,
        "trace_count": total,
        "featured_trace_id": "trc_delta_phantom01",
    }
