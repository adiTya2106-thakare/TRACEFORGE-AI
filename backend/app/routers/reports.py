"""Forensic reports and export endpoints (JSON, Print HTML, and Binary PDF)."""

import json
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Report
from app.schemas import ReportDetailOut, ReportSummaryOut
from app.services.reports import generate_report_for_trace, render_report_html, render_report_pdf

router = APIRouter(prefix="/api/reports", tags=["Forensic Reports"])


@router.get("", response_model=list[ReportSummaryOut])
def list_reports(db: Session = Depends(get_db)):
    rows = db.query(Report).order_by(Report.generated_at.desc()).all()
    return [ReportSummaryOut.model_validate(r) for r in rows]


@router.get("/{trace_id}", response_model=ReportDetailOut)
def get_or_generate_report(trace_id: str, db: Session = Depends(get_db)):
    report = generate_report_for_trace(db, trace_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found.")
    return ReportDetailOut.model_validate(report)


@router.get("/{trace_id}/export")
def export_report(
    trace_id: str,
    format: str = Query(default="json", pattern="^(json|html|pdf)$"),
    db: Session = Depends(get_db),
):
    report = generate_report_for_trace(db, trace_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Trace '{trace_id}' not found.")

    if format == "pdf":
        pdf_bytes = render_report_pdf(report)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{trace_id}_report.pdf"'},
        )

    if format == "html":
        html_content = render_report_html(report)
        return HTMLResponse(
            content=html_content,
            headers={"Content-Disposition": f'inline; filename="{trace_id}_report.html"'},
        )

    json_bytes = json.dumps(report.report_payload, indent=2, default=str).encode("utf-8")
    return Response(
        content=json_bytes,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{trace_id}_report.json"'},
    )
