"""Incidents and investigation review endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Incident, InvestigationResult, Report
from app.schemas import HumanReviewUpdateRequest, IncidentDetailOut, InvestigationOut
from app.security import require_admin_access
from app.services.serializers import serialize_incident_detail

router = APIRouter(prefix="/api", tags=["Incidents & Investigations"])


@router.get("/incidents", response_model=list[IncidentDetailOut])
def list_incidents(
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Incident)
    if category and category != "ALL":
        query = query.filter(Incident.category == category)
    if severity and severity != "ALL":
        query = query.filter(Incident.severity == severity)
    rows = query.order_by(Incident.is_featured.desc(), Incident.detected_at.desc()).all()
    return [serialize_incident_detail(db, inc) for inc in rows]


@router.get("/incidents/{incident_id}", response_model=IncidentDetailOut)
def get_incident_detail(incident_id: str, db: Session = Depends(get_db)):
    inc = db.query(Incident).filter(Incident.incident_id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return serialize_incident_detail(db, inc)


@router.patch(
    "/investigations/{investigation_id}/review",
    response_model=InvestigationOut,
    dependencies=[Depends(require_admin_access)],
)
def update_human_review_status(
    investigation_id: str,
    body: HumanReviewUpdateRequest,
    db: Session = Depends(get_db),
):
    inv = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.investigation_id == investigation_id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=404, detail=f"Investigation '{investigation_id}' not found.")

    inv.human_review_status = body.human_review_status
    db.add(inv)

    # Sync linked incident and report human-review status
    if inv.incident_id:
        inc = db.query(Incident).filter(Incident.incident_id == inv.incident_id).first()
        if inc:
            inc.status = "CLOSED" if body.human_review_status == "APPROVED" else "ACKNOWLEDGED"
            db.add(inc)

    report = db.query(Report).filter(Report.trace_id == inv.trace_id).first()
    if report:
        report.human_review_status = body.human_review_status
        payload = dict(report.report_payload or {})
        payload["human_review_status"] = body.human_review_status
        report.report_payload = payload
        db.add(report)

    db.commit()
    db.refresh(inv)
    return InvestigationOut.model_validate(inv)
