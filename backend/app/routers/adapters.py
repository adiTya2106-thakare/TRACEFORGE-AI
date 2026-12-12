"""TradingView webhook receiver & Delta-style simulated ingestion adapters."""

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import IngestResponseOut
from app.security import enforce_rate_limit
from app.services.adapters import (
    DeltaSimulatedRestAdapter,
    DeltaSimulatedRestOrderEvent,
    DeltaSimulatedWsAdapter,
    DeltaSimulatedWsEvent,
    TradingViewAlertPayload,
    TradingViewWebhookAdapter,
    get_adapter_examples,
)
from app.services.correlation import ingest_event
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace
from app.services.serializers import serialize_trace_summary
from app.services.tv_webhook import (
    get_tradingview_status,
    handle_tradingview_webhook,
    parse_tradingview_body,
)

router = APIRouter(tags=["Webhooks & Adapters"])


def _process_adapted_event(db: Session, req) -> IngestResponseOut:
    trace, ev, deduplicated, reason = ingest_event(db, req)
    if not deduplicated:
        investigate_trace(db, trace.trace_id)
        get_or_create_replay(db, trace.trace_id)
        generate_report_for_trace(db, trace.trace_id)
        compute_pattern_intelligence(db)
    return IngestResponseOut(
        trace_id=trace.trace_id,
        event_id=ev.event_id,
        deduplicated=deduplicated,
        correlation_reason=reason,
        trace=serialize_trace_summary(db, trace),
    )


@router.post(
    "/api/webhooks/tradingview",
    dependencies=[Depends(enforce_rate_limit("webhook", multiplier=1))],
)
async def tradingview_webhook_endpoint(request: Request, db: Session = Depends(get_db)):
    """Receive TradingView-compatible JSON or text/plain webhooks safely."""
    raw = await request.body()
    if len(raw) > 65536:
        raise HTTPException(status_code=413, detail="Webhook payload exceeds 64KB limit.")
    try:
        payload = parse_tradingview_body(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    is_test_hdr = request.headers.get("x-traceforge-test", "").lower() == "true"
    source_mode = "local_test" if is_test_hdr else "external_webhook"
    client_ip = request.client.host if request.client else None
    header_secret = request.headers.get("x-webhook-secret")

    try:
        return handle_tradingview_webhook(
            db,
            payload,
            source_mode=source_mode,
            source_ip=client_ip,
            header_secret=header_secret,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc))


@router.post(
    "/api/webhooks/tradingview/test",
    dependencies=[Depends(enforce_rate_limit("webhook_test", multiplier=1))],
)
async def tradingview_local_test(request: Request, db: Session = Depends(get_db)):
    """Trigger a clearly labelled local TradingView test webhook inside TRACEFORGE."""
    raw = await request.body()
    try:
        payload = parse_tradingview_body(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    client_ip = request.client.host if request.client else "127.0.0.1"
    header_secret = request.headers.get("x-webhook-secret")
    try:
        return handle_tradingview_webhook(
            db,
            payload,
            source_mode="local_test",
            source_ip=client_ip,
            header_secret=header_secret,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc))


@router.get("/api/webhooks/tradingview/status")
def tradingview_status(db: Session = Depends(get_db)):
    return get_tradingview_status(db)


@router.get("/api/adapters/examples")
def adapter_examples():
    return get_adapter_examples()


@router.post("/api/adapters/tradingview/ingest", response_model=IngestResponseOut)
def ingest_tradingview_alert(alert: TradingViewAlertPayload, db: Session = Depends(get_db)):
    req = TradingViewWebhookAdapter.to_ingest_request(alert)
    return _process_adapted_event(db, req)


@router.post("/api/adapters/delta-sim/rest", response_model=IngestResponseOut)
def ingest_delta_sim_rest(ev_payload: DeltaSimulatedRestOrderEvent, db: Session = Depends(get_db)):
    req = DeltaSimulatedRestAdapter.to_ingest_request(ev_payload)
    return _process_adapted_event(db, req)


@router.post("/api/adapters/delta-sim/ws", response_model=IngestResponseOut)
def ingest_delta_sim_ws(ev_payload: DeltaSimulatedWsEvent, db: Session = Depends(get_db)):
    req = DeltaSimulatedWsAdapter.to_ingest_request(ev_payload)
    return _process_adapted_event(db, req)
