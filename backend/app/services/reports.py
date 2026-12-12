"""Evidence-backed forensic incident report generator (JSON & Print-Friendly HTML)."""

from __future__ import annotations

import html
import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import SAFETY_POLICY
from app.models import Incident, InvestigationResult, Report, Trace
from app.services.correlation import ensure_utc
from app.services.investigator import investigate_trace
from app.services.timeline import build_timeline


def generate_report_for_trace(db: Session, trace_id: str) -> Optional[Report]:
    """Build or refresh a comprehensive forensic report for an investigated trace."""
    trace = db.query(Trace).filter(Trace.trace_id == trace_id).first()
    if not trace:
        return None

    inv = (
        db.query(InvestigationResult)
        .filter(InvestigationResult.trace_id == trace_id)
        .order_by(InvestigationResult.created_at.desc())
        .first()
    )
    if inv is None:
        inv = investigate_trace(db, trace_id)

    timeline = build_timeline(db, trace_id)
    incident = db.query(Incident).filter(Incident.trace_id == trace_id).first()

    # Build chronological event table and payload hash comparisons
    event_rows: list[dict[str, Any]] = []
    hash_map: dict[str, list[str]] = {}
    time_gaps: list[dict[str, Any]] = []

    if timeline:
        for idx, node in enumerate(timeline.events):
            event_rows.append({
                "step": idx + 1,
                "event_id": node.event_id,
                "event_type": node.event_type,
                "source": node.source,
                "status": node.status,
                "utc_timestamp": node.utc_display,
                "is_simulated_timestamp": node.is_simulated_timestamp,
                "elapsed_from_prev_ms": node.elapsed_from_prev_ms,
                "order_id": node.order_id,
                "payload_hash": node.payload_hash,
                "evidence_summary": node.evidence_summary,
                "is_deviation_point": node.is_deviation_point,
            })
            hash_map.setdefault(node.payload_hash, []).append(
                f"{node.event_id} ({node.event_type})"
            )
            if idx > 0 and (node.elapsed_from_prev_ms or 0) >= 500:
                time_gaps.append({
                    "from_event": timeline.events[idx - 1].event_id,
                    "to_event": node.event_id,
                    "gap_ms": node.elapsed_from_prev_ms,
                    "severity": "HIGH" if (node.elapsed_from_prev_ms or 0) >= 2000 else "ELEVATED",
                })

    hash_comparisons = [
        {
            "payload_hash": h,
            "occurrence_count": len(evs),
            "events": evs,
            "is_duplicate_match": len(evs) > 1,
        }
        for h, evs in hash_map.items()
    ]

    report_title = (
        f"TRACEFORGE AI Incident Report — {incident.title}"
        if incident
        else f"TRACEFORGE AI Execution Report — {trace.trace_id}"
    )
    category = incident.category if incident else (inv.fault_domain if inv else "NO_INCIDENT")

    payload: dict[str, Any] = {
        "report_header": "TRACEFORGE AI Forensic Incident Report",
        "trace_id": trace.trace_id,
        "incident_id": incident.incident_id if incident else None,
        "investigation_id": inv.investigation_id if inv else None,
        "incident_category": category,
        "severity": incident.severity if incident else "LOW",
        "instrument": trace.instrument,
        "bot_id": trace.bot_id,
        "strategy_name": trace.strategy_name,
        "incident_summary": inv.what_happened if inv else "",
        "expected_execution": inv.expected_behavior if inv else "",
        "actual_execution": inv.actual_behavior if inv else "",
        "chronological_event_table": event_rows,
        "root_cause_findings": {
            "fault_domain": inv.fault_domain if inv else "UNKNOWN",
            "deviation_point": inv.deviation_point if inv else "",
            "likely_root_cause": inv.likely_root_cause if inv else "",
            "ai_explanation": inv.ai_explanation if inv else "",
        },
        "supporting_evidence": inv.evidence_items if inv else [],
        "payload_hash_comparisons": hash_comparisons,
        "time_gaps": time_gaps,
        "timeline_warnings": [w.model_dump() for w in timeline.warnings] if timeline else [],
        "confidence_explanation": {
            "score": inv.confidence_score if inv else 0.0,
            "label": inv.confidence_label if inv else "LOW",
            "justification": inv.confidence_justification if inv else "",
        },
        "recommended_diagnostic_action": inv.recommended_action if inv else "",
        "data_limitations": inv.data_limitations if inv else [],
        "human_review_status": inv.human_review_status if inv else "PENDING_REVIEW",
        "safety_posture": {
            "read_only_mode": SAFETY_POLICY.read_only_mode,
            "requires_human_approval_for_changes": SAFETY_POLICY.requires_human_approval_for_changes,
            "is_simulated_data": trace.is_simulated,
        },
    }

    report = db.query(Report).filter(Report.trace_id == trace_id).first()
    if report is None:
        report = Report(
            report_id=f"rpt_{uuid.uuid4().hex[:10]}",
            trace_id=trace.trace_id,
            incident_id=incident.incident_id if incident else None,
            investigation_id=inv.investigation_id if inv else None,
            title=report_title,
            incident_category=category,
            instrument=trace.instrument,
            bot_id=trace.bot_id,
            report_payload=payload,
            human_review_status=inv.human_review_status if inv else "PENDING_REVIEW",
        )
        db.add(report)
    else:
        report.incident_id = incident.incident_id if incident else None
        report.investigation_id = inv.investigation_id if inv else None
        report.title = report_title
        report.incident_category = category
        report.report_payload = payload
        report.human_review_status = inv.human_review_status if inv else "PENDING_REVIEW"
        db.add(report)

    db.commit()
    db.refresh(report)
    return report


def render_report_html(report: Report) -> str:
    """Render a clean, print-friendly HTML forensic report."""
    p = report.report_payload or {}
    esc = html.escape

    events_html = "".join(
        f"""
        <tr class="{'dev-row' if row.get('is_deviation_point') else ''}">
          <td>{row.get('step')}</td>
          <td><code>{esc(str(row.get('event_id')))}</code></td>
          <td><strong>{esc(str(row.get('event_type')))}</strong></td>
          <td>{esc(str(row.get('source')))}</td>
          <td>{esc(str(row.get('status')))}</td>
          <td>{esc(str(row.get('utc_timestamp')))}</td>
          <td>{row.get('elapsed_from_prev_ms')} ms</td>
          <td><code>{esc(str(row.get('order_id') or '—'))}</code></td>
          <td><code>{esc(str(row.get('payload_hash', ''))[:14])}…</code></td>
        </tr>
        """
        for row in p.get("chronological_event_table", [])
    )

    evidence_html = "".join(
        f"""
        <li>
          <span class="tag">{esc(str(item.get('label', '')))}</span>
          <strong>{esc(str(item.get('title', '')))}</strong>:
          {esc(str(item.get('detail', '')))}
        </li>
        """
        for item in p.get("supporting_evidence", [])
    )

    limitations_html = "".join(
        f"<li>{esc(str(lim))}</li>" for lim in p.get("data_limitations", [])
    )

    rc = p.get("root_cause_findings", {})
    conf = p.get("confidence_explanation", {})

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>{esc(report.title)}</title>
  <style>
    body {{ font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }}
    h1 {{ font-size: 22px; margin: 0 0 4px 0; }}
    h2 {{ font-size: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 22px; text-transform: uppercase; letter-spacing: 0.04em; color: #1e293b; }}
    .meta {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; margin: 16px 0; font-size: 13px; }}
    .meta div strong {{ display: block; font-size: 11px; color: #64748b; text-transform: uppercase; }}
    .grid2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }}
    .box {{ border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; background: #fff; font-size: 13px; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }}
    th, td {{ border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }}
    th {{ background: #f1f5f9; font-weight: 600; }}
    .dev-row {{ background: #fef2f2; }}
    .tag {{ display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: #e0f2fe; color: #0369a1; margin-right: 6px; }}
    code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }}
    @media print {{ body {{ margin: 12px; }} }}
  </style>
</head>
<body>
  <h1>{esc(report.title)}</h1>
  <div style="font-size:12px;color:#475569;">TRACEFORGE AI — Read-Only Execution Forensics Report (Simulated Telemetry Prototype)</div>
  <div class="meta">
    <div><strong>Report ID</strong><code>{esc(report.report_id)}</code></div>
    <div><strong>Trace ID</strong><code>{esc(report.trace_id)}</code></div>
    <div><strong>Incident Category</strong>{esc(str(p.get('incident_category')))} ({esc(str(p.get('severity')))})</div>
    <div><strong>Human Review</strong>{esc(str(p.get('human_review_status')))}</div>
    <div><strong>Instrument</strong>{esc(str(p.get('instrument')))}</div>
    <div><strong>Bot ID</strong>{esc(str(p.get('bot_id')))}</div>
    <div><strong>Generated At</strong>{ensure_utc(report.generated_at).strftime('%Y-%m-%d %H:%M:%S UTC')}</div>
    <div><strong>Confidence</strong>{conf.get('label')} ({int(float(conf.get('score', 0)) * 100)}%)</div>
  </div>

  <h2>Incident Summary</h2>
  <p style="font-size:13px;">{esc(str(p.get('incident_summary', '')))}</p>

  <div class="grid2">
    <div class="box"><strong>Expected Execution</strong><p>{esc(str(p.get('expected_execution', '')))}</p></div>
    <div class="box"><strong>Actual Execution</strong><p>{esc(str(p.get('actual_execution', '')))}</p></div>
  </div>

  <h2>Root-Cause Findings</h2>
  <div class="box">
    <p><strong>Deviation Point:</strong> {esc(str(rc.get('deviation_point', '')))}</p>
    <p><strong>Likely Root Cause:</strong> {esc(str(rc.get('likely_root_cause', '')))}</p>
    <p><strong>AI-Assisted Grounded Explanation:</strong> {esc(str(rc.get('ai_explanation', '')))}</p>
    <p><strong>Confidence Justification:</strong> {esc(str(conf.get('justification', '')))}</p>
  </div>

  <h2>Chronological Event Table</h2>
  <table>
    <thead>
      <tr><th>#</th><th>Event ID</th><th>Event Type</th><th>Source</th><th>Status</th><th>Timestamp (UTC)</th><th>Delta</th><th>Order ID</th><th>Payload Hash</th></tr>
    </thead>
    <tbody>{events_html}</tbody>
  </table>

  <h2>Supporting Evidence</h2>
  <ul style="font-size:13px;">{evidence_html}</ul>

  <h2>Recommended Diagnostic Action</h2>
  <div class="box">{esc(str(p.get('recommended_diagnostic_action', '')))}</div>

  <h2>Data Limitations & Safety Posture</h2>
  <ul style="font-size:12px;color:#475569;">{limitations_html}</ul>
</body>
</html>"""
