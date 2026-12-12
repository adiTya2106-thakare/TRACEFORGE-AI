"""Execution traces, ingestion, timeline, and investigation endpoints."""

import math
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ExecutionEvent, Incident, InvestigationResult, Trace
from app.schemas import (
    EventIngestRequest,
    ExecutionEventOut,
    IncidentOut,
    IngestResponseOut,
    InvestigationOut,
    PaginatedTracesOut,
    TimelineOut,
    TraceDetailOut,
)
from app.services.correlation import ingest_event
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace
from app.services.serializers import serialize_trace_summary
from app.services.timeline import build_timeline

router = APIRouter(prefix="/api/traces", tags=["Execution Traces"])


@router.get("", response_model=PaginatedTracesOut)
def list_traces(
    search: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    execution_result: Optional[str] = Query(default=None),
    instrument: Optional[str] = Query(default=None),
    bot_id: Optional[str] = Query(default=None),
    sort_by: str = Query(default="started_at"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Trace)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (Trace.trace_id.ilike(term))
            | (Trace.instrument.ilike(term))
            | (Trace.bot_id.ilike(term))
            | (Trace.strategy_name.ilike(term))
        )
    if status and status != "ALL":
        query = query.filter(Trace.status == status)
    if execution_result and execution_result != "ALL":
        query = query.filter(Trace.execution_result == execution_result)
    if instrument and instrument != "ALL":
        query = query.filter(Trace.instrument == instrument)
    if bot_id and bot_id != "ALL":
        query = query.filter(Trace.bot_id == bot_id)

    sort_col_map = {
        "started_at": Trace.started_at,
        "trace_id": Trace.trace_id,
        "instrument": Trace.instrument,
        "bot_id": Trace.bot_id,
        "observed_qty": Trace.observed_qty,
        "execution_result": Trace.execution_result,
    }
    col = sort_col_map.get(sort_by, Trace.started_at)
    query = query.order_by(col.asc() if sort_dir.lower() == "asc" else col.desc())

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    rows = query.offset(offset).limit(page_size).all()

    return PaginatedTracesOut(
        items=[serialize_trace_summary(db, t) for t in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("/ingest", response_model=IngestResponseOut)
def ingest_execution_event(req: EventIngestRequest, db: Session = Depends(get_db)):
    trace, ev, deduplicated, reason = ingest_event(db, req)
    if not deduplicated:
        # Refresh investigation and patterns when terminal or abnormal event arrives
        if ev.status in {"ERROR", "FAILED", "DUPLICATE", "DELAYED", "WARNING"} or ev.event_type in {
            "ORDER_FILLED",
            "ORDER_PARTIALLY_FILLED",
            "ORDER_REJECTED",
        }:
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


@router.get("/{trace_id}", response_model=TraceDetailOut)
def get_trace_detail(trace_id: str, db: Session = Depends(get_db)):
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found.")

    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace_id)
        .order_by(ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc())
        .all()
    )
    incidents = db.query(Incident).filter(Incident.trace_id == trace_id).all()
    inv = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )

    summary = serialize_trace_summary(db, trace)
    return TraceDetailOut(
        **summary.model_dump(),
        events=[ExecutionEventOut.model_validate(e) for e in events],
        incidents=[IncidentOut.model_validate(i) for i in incidents],
        latest_investigation=InvestigationOut.model_validate(inv) if inv else None,
    )


@router.get("/{trace_id}/timeline", response_model=TimelineOut)
def get_trace_timeline(trace_id: str, db: Session = Depends(get_db)):
    timeline = build_timeline(db, trace_id)
    if timeline is None:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found.")
    return timeline


@router.post("/{trace_id}/investigate", response_model=InvestigationOut)
def run_trace_investigation(trace_id: str, db: Session = Depends(get_db)):
    inv = investigate_trace(db, trace_id)
    if inv is None:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found.")
    get_or_create_replay(db, trace_id)
    generate_report_for_trace(db, trace_id)
    compute_pattern_intelligence(db)
    return InvestigationOut.model_validate(inv)
