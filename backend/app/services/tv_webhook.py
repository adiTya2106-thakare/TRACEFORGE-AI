"""TradingView-compatible webhook parser, authentication, and alert log service."""

from __future__ import annotations

import hmac
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import get_tradingview_webhook_secret
from app.models import IntegrationEventLog, TradingViewAlertLog
from app.schemas import EventIngestRequest
from app.services.correlation import ingest_event, sanitize_payload
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace
from app.services.serializers import serialize_trace_summary

TRADINGVIEW_OFFICIAL_IPS = [
    "52.89.214.238",
    "34.212.75.30",
    "54.218.53.128",
    "52.32.178.7",
]


def parse_tradingview_body(raw_bytes: bytes) -> dict[str, Any]:
    """Parse JSON or text/plain JSON alert payloads safely."""
    text = raw_bytes.decode("utf-8", errors="replace").strip()
    if not text:
        raise ValueError("Empty webhook body")
    parsed = json.loads(text)
    if not isinstance(parsed, dict):
        raise ValueError("Webhook payload must be a JSON object")
    return parsed


def verify_webhook_secret(payload: dict[str, Any], header_secret: Optional[str]) -> bool:
    """Validate optional shared secret without leaking expected secret."""
    expected = get_tradingview_webhook_secret()
    if not expected:
        return True
    candidate = (header_secret or str(payload.get("passphrase") or payload.get("secret") or "")).strip()
    if not candidate:
        return False
    return hmac.compare_digest(candidate, expected)


def handle_tradingview_webhook(
    db: Session,
    payload: dict[str, Any],
    *,
    source_mode: str = "external_webhook",
    source_ip: Optional[str] = None,
    header_secret: Optional[str] = None,
) -> dict[str, Any]:
    """Validate, log, ingest, investigate, and correlate a TradingView-style alert."""
    sanitized = sanitize_payload(payload)
    symbol = str(payload.get("instrument") or payload.get("ticker") or payload.get("symbol") or "BTCUSD").upper()
    action = str(payload.get("action") or payload.get("side") or "BUY").upper()
    if action not in {"BUY", "SELL"}:
        action = "BUY"

    try:
        qty = float(payload.get("qty") or payload.get("contracts") or 1.0)
    except (TypeError, ValueError):
        qty = 1.0
    if qty <= 0:
        qty = 1.0

    try:
        price = float(payload["price"]) if payload.get("price") is not None else None
    except (TypeError, ValueError):
        price = None

    signal_id = str(
        payload.get("signal_id")
        or payload.get("alert_id")
        or f"tv_{uuid.uuid4().hex[:8]}"
    )
    bot_id = str(payload.get("bot_id") or "bot_tv_webhook_01")
    strategy = str(payload.get("strategy") or payload.get("strategy_name") or "TradingView_Webhook_Alert")
    attempt = int(payload.get("attempt") or 1)

    if not verify_webhook_secret(payload, header_secret):
        alert_row = TradingViewAlertLog(
            alert_id=f"tva_{uuid.uuid4().hex[:10]}",
            trace_id=None,
            signal_id=signal_id,
            symbol=symbol,
            action=action,
            qty=qty,
            price=price,
            source_mode=source_mode,
            source_ip=source_ip,
            validation_status="REJECTED_SECRET",
            error_detail="Invalid or missing TradingView webhook secret.",
            sanitized_payload=sanitized,
        )
        db.add(alert_row)
        db.add(
            IntegrationEventLog(
                log_id=f"ilg_{uuid.uuid4().hex[:10]}",
                integration_name="tradingview_webhook",
                status="WARNING",
                message=f"Rejected TradingView webhook ({source_mode}) due to secret mismatch.",
            )
        )
        db.commit()
        raise PermissionError("Webhook authentication failed: invalid or missing secret.")

    branch = f"retry-branch-{attempt - 1}" if attempt > 1 else "main"
    status = "DUPLICATE" if attempt > 1 else "SUCCESS"
    req = EventIngestRequest(
        event_type="WEBHOOK_RECEIVED",
        bot_id=bot_id,
        instrument=symbol,
        strategy_name=strategy,
        expected_side=action,
        expected_qty=qty,
        branch_id=branch,
        event_timestamp=datetime.now(timezone.utc),
        timestamp_precision="millisecond",
        is_simulated_timestamp=(source_mode == "local_test"),
        source=f"TradingView({source_mode})",
        status=status,
        payload=sanitized,
        correlation_info={
            "signal_id": signal_id,
            "attempt": attempt,
            "source_mode": source_mode,
            "source_ip": source_ip or "local",
        },
        evidence_summary=(
            f"TradingView alert ({source_mode}) attempt #{attempt}: {action} {qty:g} {symbol} "
            f"(signal_id={signal_id})."
        ),
    )

    trace, ev, deduplicated, reason = ingest_event(db, req)

    alert_row = TradingViewAlertLog(
        alert_id=f"tva_{uuid.uuid4().hex[:10]}",
        trace_id=trace.trace_id,
        signal_id=signal_id,
        symbol=symbol,
        action=action,
        qty=qty,
        price=price,
        source_mode=source_mode,
        source_ip=source_ip,
        validation_status="ACCEPTED",
        sanitized_payload=sanitized,
    )
    db.add(alert_row)
    db.add(
        IntegrationEventLog(
            log_id=f"ilg_{uuid.uuid4().hex[:10]}",
            integration_name="tradingview_webhook",
            status="CONNECTED",
            message=f"Processed TradingView alert ({source_mode}) -> {trace.trace_id}",
            detail={"signal_id": signal_id, "symbol": symbol, "source_mode": source_mode},
        )
    )
    db.commit()

    if not deduplicated:
        investigate_trace(db, trace.trace_id)
        get_or_create_replay(db, trace.trace_id)
        generate_report_for_trace(db, trace.trace_id)
        compute_pattern_intelligence(db)

    return {
        "alert_id": alert_row.alert_id,
        "trace_id": trace.trace_id,
        "event_id": ev.event_id,
        "deduplicated": deduplicated,
        "correlation_reason": reason,
        "source_mode": source_mode,
        "execution_note": "Simulated downstream execution posture (no live exchange order submitted).",
        "trace": serialize_trace_summary(db, trace),
    }


def get_tradingview_status(db: Session) -> dict[str, Any]:
    alerts = (
        db.query(TradingViewAlertLog)
        .order_by(TradingViewAlertLog.received_at.desc())
        .limit(30)
        .all()
    )
    external_count = (
        db.query(TradingViewAlertLog)
        .filter(TradingViewAlertLog.source_mode == "external_webhook", TradingViewAlertLog.validation_status == "ACCEPTED")
        .count()
    )
    local_test_count = (
        db.query(TradingViewAlertLog)
        .filter(TradingViewAlertLog.source_mode == "local_test")
        .count()
    )
    latest = alerts[0] if alerts else None
    secret_enabled = bool(get_tradingview_webhook_secret())

    return {
        "receiver_status": "LISTENING",
        "webhook_path": "/api/webhooks/tradingview",
        "local_test_path": "/api/webhooks/tradingview/test",
        "secret_auth_enabled": secret_enabled,
        "external_alerts_received": external_count,
        "local_test_alerts_received": local_test_count,
        "actual_external_alert_received": external_count > 0,
        "official_requirements": {
            "allowed_ports": [80, 443],
            "ipv4_only": True,
            "response_timeout_sec": 3,
            "official_source_ips": TRADINGVIEW_OFFICIAL_IPS,
            "tunnel_note": (
                "TradingView sends alerts only to public HTTP (80) or HTTPS (443) endpoints. "
                "For external TradingView delivery during local development, expose ONLY POST /api/webhooks/tradingview "
                "behind a restricted reverse proxy or HTTPS tunnel—never expose /docs, database, or admin routes."
            ),
        },
        "example_alert_payload": {
            "strategy": "TV_Momentum_Breakout",
            "signal_id": "tv_{{timenow}}",
            "bot_id": "bot_tv_btc_01",
            "ticker": "{{ticker}}",
            "action": "{{strategy.order.action}}",
            "qty": 2,
            "price": "{{close}}",
            "time": "{{time}}",
        },
        "last_received_alert": {
            "alert_id": latest.alert_id,
            "trace_id": latest.trace_id,
            "signal_id": latest.signal_id,
            "symbol": latest.symbol,
            "action": latest.action,
            "qty": latest.qty,
            "price": latest.price,
            "source_mode": latest.source_mode,
            "validation_status": latest.validation_status,
            "received_at": latest.received_at.isoformat(),
        } if latest else None,
        "history": [
            {
                "alert_id": a.alert_id,
                "trace_id": a.trace_id,
                "signal_id": a.signal_id,
                "symbol": a.symbol,
                "action": a.action,
                "qty": a.qty,
                "price": a.price,
                "source_mode": a.source_mode,
                "validation_status": a.validation_status,
                "error_detail": a.error_detail,
                "received_at": a.received_at.isoformat(),
            }
            for a in alerts
        ],
    }
