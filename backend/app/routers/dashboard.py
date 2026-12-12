"""Overview dashboard summary endpoint backed strictly by SQLite records."""

from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ExecutionEvent, Incident, InvestigationResult, Trace
from app.schemas import DashboardSummaryOut
from app.services.correlation import ensure_utc
from app.services.serializers import serialize_incident_detail

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(db: Session = Depends(get_db)):
    traces = db.query(Trace).order_by(Trace.started_at.desc()).all()
    incidents = db.query(Incident).order_by(Incident.detected_at.desc()).all()
    events = db.query(ExecutionEvent).order_by(ExecutionEvent.event_timestamp.asc()).all()
    investigations = db.query(InvestigationResult).all()

    open_investigations = sum(
        1 for inv in investigations if inv.fault_domain != "NO_INCIDENT" and inv.human_review_status == "PENDING_REVIEW"
    )
    duplicate_alerts = sum(1 for inc in incidents if inc.category == "DUPLICATE_EXECUTION")
    auth_failures = sum(1 for inc in incidents if inc.category == "AUTH")
    rate_limit_events = sum(
        1
        for ev in events
        if (ev.event_type == "RATE_LIMIT_CHECK" and ev.status in {"ERROR", "FAILED"})
        or (
            ev.event_type == "ORDER_REJECTED"
            and any(k in str((ev.sanitized_payload or {}).get("reason", "")).lower() for k in ("rate", "429"))
        )
    )

    metrics = {
        "total_execution_traces": len(traces),
        "total_incidents": len(incidents),
        "open_investigations": open_investigations,
        "duplicate_execution_alerts": duplicate_alerts,
        "authentication_failures": auth_failures,
        "rate_limit_events": rate_limit_events,
    }

    cat_map: dict[str, int] = defaultdict(int)
    sev_map: dict[str, int] = defaultdict(int)
    for inc in incidents:
        cat_map[inc.category] += 1
        sev_map[inc.severity] += 1

    category_distribution = [
        {"category": k, "count": v}
        for k, v in sorted(cat_map.items(), key=lambda x: x[1], reverse=True)
    ]
    severity_order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    severity_distribution = [
        {"severity": k, "count": v}
        for k, v in sorted(sev_map.items(), key=lambda x: severity_order.get(x[0], 99))
    ]

    # Events over time grouped by UTC hour
    ev_buckets: dict[str, dict[str, int]] = defaultdict(lambda: {"events": 0, "anomalies": 0})
    for ev in events:
        b = ensure_utc(ev.event_timestamp).strftime("%H:00")
        ev_buckets[b]["events"] += 1
        if ev.status in {"ERROR", "FAILED", "DELAYED", "DUPLICATE", "WARNING"}:
            ev_buckets[b]["anomalies"] += 1
    events_over_time = [
        {"time": k, "events": v["events"], "anomalies": v["anomalies"]}
        for k, v in sorted(ev_buckets.items())
    ]

    # Incident trends by UTC hour
    inc_buckets: dict[str, int] = defaultdict(int)
    for inc in incidents:
        b = ensure_utc(inc.detected_at).strftime("%H:00")
        inc_buckets[b] += 1
    incident_trends = [
        {"time": k, "incidents": v}
        for k, v in sorted(inc_buckets.items())
    ]

    # Recent activity rows from traces + latest event
    recent_activity = []
    for tr in traces[:10]:
        tr_events = [e for e in events if e.trace_id == tr.trace_id]
        latest = tr_events[-1] if tr_events else None
        recent_activity.append({
            "trace_id": tr.trace_id,
            "instrument": tr.instrument,
            "bot_id": tr.bot_id,
            "event": latest.event_type if latest else "TRACE_CREATED",
            "execution_result": tr.execution_result,
            "status": tr.status,
            "timestamp": ensure_utc(tr.completed_at or tr.started_at).isoformat(),
        })

    featured_inc = (
        db.query(Incident)
        .filter(Incident.is_featured.is_(True))
        .order_by(Incident.detected_at.desc())
        .first()
    )
    if not featured_inc and incidents:
        featured_inc = incidents[0]

    return DashboardSummaryOut(
        metrics=metrics,
        category_distribution=category_distribution,
        severity_distribution=severity_distribution,
        events_over_time=events_over_time,
        incident_trends=incident_trends,
        recent_activity=recent_activity,
        featured_incident=serialize_incident_detail(db, featured_inc) if featured_inc else None,
    )
