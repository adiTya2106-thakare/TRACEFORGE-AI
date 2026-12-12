"""Integration readiness adapters & local TradingView-style webhook endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import IngestResponseOut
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

router = APIRouter(tags=["Webhooks & Adapters (Simulated)"])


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


@router.post("/api/webhooks/tradingview", response_model=IngestResponseOut)
def tradingview_webhook_endpoint(alert: TradingViewAlertPayload, db: Session = Depends(get_db)):
    """Local TradingView-style webhook ingestion endpoint (simulated, read-only)."""
    req = TradingViewWebhookAdapter.to_ingest_request(alert)
    return _process_adapted_event(db, req)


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
