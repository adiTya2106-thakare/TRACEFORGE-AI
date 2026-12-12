"""Shared serialization helpers for traces and incidents."""

from sqlalchemy.orm import Session

from app.models import ExecutionEvent, Incident, InvestigationResult, Trace
from app.schemas import IncidentDetailOut, IncidentOut, InvestigationOut, TraceSummaryOut


def serialize_trace_summary(db: Session, trace: Trace) -> TraceSummaryOut:
    events = (
        db.query(ExecutionEvent)
        .filter(ExecutionEvent.trace_id == trace.trace_id)
        .order_by(ExecutionEvent.event_timestamp.desc(), ExecutionEvent.sequence_index.desc())
        .all()
    )
    inc_count = db.query(Incident).filter(Incident.trace_id == trace.trace_id).count()
    return TraceSummaryOut(
        trace_id=trace.trace_id,
        bot_id=trace.bot_id,
        instrument=trace.instrument,
        strategy_name=trace.strategy_name,
        expected_side=trace.expected_side,
        expected_qty=trace.expected_qty,
        observed_qty=trace.observed_qty,
        expected_order_count=trace.expected_order_count,
        observed_order_count=trace.observed_order_count,
        execution_result=trace.execution_result,
        status=trace.status,
        is_simulated=trace.is_simulated,
        scenario_key=trace.scenario_key,
        started_at=trace.started_at,
        completed_at=trace.completed_at,
        event_count=len(events),
        incident_count=inc_count,
        latest_event_type=events[0].event_type if events else None,
    )


def serialize_incident_detail(db: Session, inc: Incident) -> IncidentDetailOut:
    trace = db.query(Trace).filter(Trace.trace_id == inc.trace_id).first()
    inv = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == inc.trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )
    base = IncidentOut.model_validate(inc)
    return IncidentDetailOut(
        **base.model_dump(),
        trace=serialize_trace_summary(db, trace) if trace else None,
        investigation=InvestigationOut.model_validate(inv) if inv else None,
    )
